package se.sundsvall.rtjmanagement.types.egensotning.details.api;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.types.egensotning.details.api.model.EgensotningDetails;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.ERRAND_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.FASTIGHET;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.PERSONNUMMER;

class EgensotningDetailsResourceTest extends AbstractResourceTest {

	private static final String PATH = "/2281/EGENSOTNING/errands/" + ERRAND_ID + "/egensotning-details";

	@Test
	void upsert() {
		final var request = EgensotningDetails.create().withPersonnummer(PERSONNUMMER).withFastighetsbeteckning(FASTIGHET);

		webTestClient.put().uri(PATH).contentType(APPLICATION_JSON).bodyValue(request).exchange()
			.expectStatus().isNoContent();

		verify(egensotningDetailsService).upsert("2281", "EGENSOTNING", ERRAND_ID, request);
	}

	// Kontrollresultat och giltighetstid ägs av systemet och får inte kunna sättas utifrån.
	@ParameterizedTest
	@ValueSource(strings = {
		"\"registeredAtProperty\": true", "\"lastOutcome\": \"AUTO_APPROVE\"", "\"documentsValid\": true", "\"validUntil\": \"2040-01-01\"", "\"personnummer\": \"123\""
	})
	void upsertWithInvalidBody(final String field) {
		webTestClient.put().uri(PATH).contentType(APPLICATION_JSON).bodyValue("{" + field + "}").exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(egensotningDetailsService);
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"/1/EGENSOTNING/errands/" + ERRAND_ID, "/2281/fel.namn/errands/" + ERRAND_ID, "/2281/EGENSOTNING/errands/fel"
	})
	void invalidPath(final String path) {
		final var uri = path + "/egensotning-details";
		webTestClient.put().uri(uri).contentType(APPLICATION_JSON).bodyValue(EgensotningDetails.create()).exchange().expectStatus().isBadRequest();
		webTestClient.get().uri(uri).exchange().expectStatus().isBadRequest();
		webTestClient.delete().uri(uri).exchange().expectStatus().isBadRequest();

		verifyNoInteractions(egensotningDetailsService);
	}

	@Test
	void read() {
		when(egensotningDetailsService.read("2281", "EGENSOTNING", ERRAND_ID))
			.thenReturn(EgensotningDetails.create().withFastighetsbeteckning(FASTIGHET).withSupplementNeeds(List.of("MISSING_UTBILDNINGSINTYG")));

		webTestClient.get().uri(PATH).exchange()
			.expectStatus().isOk()
			.expectBody()
			.jsonPath("$.fastighetsbeteckning").isEqualTo(FASTIGHET)
			.jsonPath("$.supplementNeeds[0]").isEqualTo("MISSING_UTBILDNINGSINTYG");
	}

	@Test
	void readMissing() {
		when(egensotningDetailsService.read("2281", "EGENSOTNING", ERRAND_ID)).thenThrow(Problem.valueOf(NOT_FOUND, "finns inte"));

		webTestClient.get().uri(PATH).exchange()
			.expectStatus().isNotFound()
			.expectBody().jsonPath("$.detail").isEqualTo("finns inte");
	}

	@Test
	void delete() {
		webTestClient.delete().uri(PATH).exchange()
			.expectStatus().isNoContent();

		verify(egensotningDetailsService).delete("2281", "EGENSOTNING", ERRAND_ID);
	}
}
