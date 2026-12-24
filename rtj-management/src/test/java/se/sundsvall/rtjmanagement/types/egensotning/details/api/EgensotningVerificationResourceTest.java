package se.sundsvall.rtjmanagement.types.egensotning.details.api;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.types.egensotning.details.api.model.EgensotningVerificationResult;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.ERRAND_ID;

class EgensotningVerificationResourceTest extends AbstractResourceTest {

	@Test
	void verifyApplication() {
		when(egensotningVerificationService.verify("2281", "EGENSOTNING", ERRAND_ID)).thenReturn(EgensotningVerificationResult.create()
			.withOutcome("NEEDS_MANUAL_REVIEW").withManualReviewReason("NOT_REGISTERED").withRegisteredAtProperty(false));

		webTestClient.post().uri("/2281/EGENSOTNING/errands/" + ERRAND_ID + "/egensotning-details/verify").exchange()
			.expectStatus().isOk()
			.expectBody()
			.jsonPath("$.outcome").isEqualTo("NEEDS_MANUAL_REVIEW")
			.jsonPath("$.manualReviewReason").isEqualTo("NOT_REGISTERED")
			.jsonPath("$.registeredAtProperty").isEqualTo(false);
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"/1/EGENSOTNING/errands/" + ERRAND_ID, "/2281/fel.namn/errands/" + ERRAND_ID, "/2281/EGENSOTNING/errands/fel"
	})
	void invalidPath(final String path) {
		webTestClient.post().uri(path + "/egensotning-details/verify").exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(egensotningVerificationService);
	}
}
