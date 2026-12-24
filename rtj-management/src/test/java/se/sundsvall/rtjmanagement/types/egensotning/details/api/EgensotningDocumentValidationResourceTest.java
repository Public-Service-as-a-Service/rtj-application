package se.sundsvall.rtjmanagement.types.egensotning.details.api;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.types.egensotning.details.api.model.DocumentValidationResult;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.ERRAND_ID;

class EgensotningDocumentValidationResourceTest extends AbstractResourceTest {

	@Test
	void validateDocuments() {
		when(egensotningDocumentValidationService.validateDocuments("2281", "EGENSOTNING", ERRAND_ID))
			.thenReturn(DocumentValidationResult.create().withValid(false).withReason("Fel dokument"));

		webTestClient.post().uri("/2281/EGENSOTNING/errands/" + ERRAND_ID + "/egensotning-details/validate-documents").exchange()
			.expectStatus().isOk()
			.expectBody()
			.jsonPath("$.valid").isEqualTo(false)
			.jsonPath("$.reason").isEqualTo("Fel dokument");
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"/1/EGENSOTNING/errands/" + ERRAND_ID, "/2281/fel.namn/errands/" + ERRAND_ID, "/2281/EGENSOTNING/errands/fel"
	})
	void invalidPath(final String path) {
		webTestClient.post().uri(path + "/egensotning-details/validate-documents").exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(egensotningDocumentValidationService);
	}
}
