package se.sundsvall.rtjmanagement.types.egensotning.details.api;

import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.types.egensotning.details.api.model.RevokeRequest;

import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.ERRAND_ID;

class EgensotningRevocationResourceTest extends AbstractResourceTest {

	private static final String PATH = "/2281/EGENSOTNING/errands/" + ERRAND_ID + "/egensotning-details/revoke";

	@Test
	void revoke() {
		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(new RevokeRequest("BSK_FAILED")).exchange()
			.expectStatus().isNoContent();

		verify(egensotningRevocationService).revoke("2281", "EGENSOTNING", ERRAND_ID, "BSK_FAILED");
	}

	@ParameterizedTest
	@NullSource
	@MethodSource("invalidReasons")
	void invalidReason(final String reason) {
		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(new RevokeRequest(reason)).exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(egensotningRevocationService);
	}

	static Stream<String> invalidReasons() {
		return Stream.of(" ", "x".repeat(2049));
	}

	@Test
	void notRevocable() {
		doThrow(Problem.valueOf(CONFLICT, "inte beslutat")).when(egensotningRevocationService).revoke("2281", "EGENSOTNING", ERRAND_ID, "BSK_FAILED");

		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(new RevokeRequest("BSK_FAILED")).exchange()
			.expectStatus().isEqualTo(CONFLICT)
			.expectBody().jsonPath("$.detail").isEqualTo("inte beslutat");
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"/1/EGENSOTNING/errands/" + ERRAND_ID, "/2281/fel.namn/errands/" + ERRAND_ID, "/2281/EGENSOTNING/errands/fel"
	})
	void invalidPath(final String path) {
		webTestClient.post().uri(path + "/egensotning-details/revoke").contentType(APPLICATION_JSON).bodyValue(new RevokeRequest("BSK_FAILED")).exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(egensotningRevocationService);
	}
}
