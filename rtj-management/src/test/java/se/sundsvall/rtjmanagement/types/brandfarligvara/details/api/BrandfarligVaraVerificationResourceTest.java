package se.sundsvall.rtjmanagement.types.brandfarligvara.details.api;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.types.brandfarligvara.details.api.model.BrandfarligVaraVerificationResult;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.NOT_FOUND;

class BrandfarligVaraVerificationResourceTest extends AbstractResourceTest {

	private static final String ERRAND_ID = UUID.randomUUID().toString();
	private static final String PATH = "/{municipalityId}/{namespace}/errands/{errandId}/brandfarlig-vara-details/verify";

	@Test
	void verifyApplication() {
		when(brandfarligVaraVerificationService.verify("2281", "BRANDFARLIG_VARA", ERRAND_ID)).thenReturn(BrandfarligVaraVerificationResult.create()
			.withOutcome("NEEDS_SUPPLEMENT")
			.withBilagaPresent(false)
			.withProductsPresent(true)
			.withSupplementReason("bilaga")
			.withDecisionDescription("beslutstext"));

		webTestClient.post().uri(PATH, "2281", "BRANDFARLIG_VARA", ERRAND_ID).exchange()
			.expectStatus().isOk()
			.expectBody()
			.jsonPath("$.outcome").isEqualTo("NEEDS_SUPPLEMENT")
			.jsonPath("$.bilagaPresent").isEqualTo(false)
			.jsonPath("$.productsPresent").isEqualTo(true)
			.jsonPath("$.supplementReason").isEqualTo("bilaga")
			.jsonPath("$.decisionDescription").isEqualTo("beslutstext");
	}

	@Test
	void verifyUnknownErrand() {
		when(brandfarligVaraVerificationService.verify("2281", "BRANDFARLIG_VARA", ERRAND_ID)).thenThrow(Problem.valueOf(NOT_FOUND, "saknas"));

		webTestClient.post().uri(PATH, "2281", "BRANDFARLIG_VARA", ERRAND_ID).exchange()
			.expectStatus().isNotFound();
	}

	@ParameterizedTest
	@CsvSource({
		"22-81,BRANDFARLIG_VARA,3f0f1b52-6b0e-4c1e-9a53-0a4c1c1b2f11",
		"2281,fel.namespace,3f0f1b52-6b0e-4c1e-9a53-0a4c1c1b2f11",
		"2281,BRANDFARLIG_VARA,fel"
	})
	void verifyWithInvalidPath(final String municipalityId, final String namespace, final String errandId) {
		webTestClient.post().uri(PATH, municipalityId, namespace, errandId).exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(brandfarligVaraVerificationService);
	}
}
