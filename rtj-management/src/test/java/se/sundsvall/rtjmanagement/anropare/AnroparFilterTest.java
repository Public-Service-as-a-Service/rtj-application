package se.sundsvall.rtjmanagement.anropare;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatusCode;
import se.sundsvall.rtjmanagement.AbstractResourceTest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verifyNoInteractions;

/** Anropar tjänsten över riktig HTTP, så att även filtrets plats i kedjan provas. */
class AnroparFilterTest extends AbstractResourceTest {

	private static final String ERRANDS = "/2281/EGENSOTNING/errands";

	private HttpStatusCode status(final String path, final String authorization) {
		return webTestClient.mutate().defaultHeaders(headers -> {
			headers.remove(HttpHeaders.AUTHORIZATION);
			if (authorization != null) {
				headers.set(HttpHeaders.AUTHORIZATION, authorization);
			}
		}).build().get().uri(path).exchange().returnResult(String.class).getStatus();
	}

	@ParameterizedTest
	@ValueSource(strings = {
		ERRANDS, "/actuator/health", "/actuator/env", "/api-docs", "/finns-inte"
	})
	void nothingAnswersWithoutAKey(final String path) {
		assertThat(status(path, null).value()).isEqualTo(401);
		verifyNoInteractions(errandService);
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"Bearer fel", "Bearer ", "webbens-nyckel-i-testerna-1234567890", "Basic webbens-nyckel-i-testerna-1234567890",
		// Ärendetjänstens egen nyckel gäller bara hos processmotorn.
		"Bearer arendetjanstens-nyckel-i-testerna-1234"
	})
	void aWrongKeyIsRefused(final String authorization) {
		assertThat(status(ERRANDS, authorization).value()).isEqualTo(401);
		verifyNoInteractions(errandService);
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"webbens-nyckel-i-testerna-1234567890", "processmotorns-nyckel-i-testerna-1234"
	})
	void eachCallerIsLetInWithItsOwnKey(final String key) {
		assertThat(status("/api-docs", "Bearer " + key).value()).isEqualTo(200);
	}

	@Test
	void theRefusalIsAProblemWithoutDetailsAboutTheKeys() {
		webTestClient.mutate().defaultHeaders(headers -> headers.remove(HttpHeaders.AUTHORIZATION)).build()
			.get().uri(ERRANDS).exchange()
			.expectHeader().contentTypeCompatibleWith("application/problem+json")
			.expectHeader().valueEquals(HttpHeaders.WWW_AUTHENTICATE, "Bearer")
			.expectBody().json("""
				{"title": "Unauthorized", "status": 401, "detail": "Service key is missing or wrong"}""");
	}
}
