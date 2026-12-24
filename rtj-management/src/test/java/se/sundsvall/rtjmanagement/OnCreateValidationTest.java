package se.sundsvall.rtjmanagement;

import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.MediaType.APPLICATION_JSON;

/**
 * Regler utan grupp (sökvägar, format, längder) ska gälla även för anrop som valideras med OnCreate.
 */
class OnCreateValidationTest extends AbstractResourceTest {

	private static final String ERRAND_ID = UUID.randomUUID().toString();

	private static final Map<String, Map<String, Object>> VALID_BODIES = Map.of(
		"stakeholders", Map.of("role", "APPLICANT"),
		"permits", Map.of("permitType", "BRANDFARLIG_VARA"),
		"decisions", Map.of("decisionType", "FINAL", "value", "APPROVED"),
		"remisser", Map.of("instans", "POLIS"));

	@ParameterizedTest
	@CsvSource({
		"/2281/NS/errands/fel, stakeholders, errandId",
		"/2281/NS/errands/fel, permits, errandId",
		"/2281/NS/errands/fel, decisions, errandId",
		"/2281/NS/errands/fel, remisser, errandId",
		"/fel/NS/errands/ID, stakeholders, municipalityId",
		"/fel/NS/errands/ID, permits, municipalityId",
		"/fel/NS/errands/ID, decisions, municipalityId",
		"/fel/NS/errands/ID, remisser, municipalityId",
		"/2281/N!/errands/ID, permits, namespace"
	})
	void invalidPathIsRejected(final String errandPath, final String resource, final String field) {
		post(errandPath.replace("ID", ERRAND_ID) + "/" + resource, VALID_BODIES.get(resource), field);
	}

	@ParameterizedTest
	@CsvSource({
		"applicantEmail, inte-epost, /2281/NS/errands",
		"municipalityId, anna@example.se, /fel/NS/errands"
	})
	void invalidErrandIsRejected(final String field, final String email, final String path) {
		post(path, Map.of("typeSlug", "EGENSOTNING", "title", "Ansökan", "applicantEmail", email), field);
	}

	@ParameterizedTest
	@CsvSource({
		"remisser, instans, POLIS, status, OKAND", "permits, permitType, BRANDFARLIG_VARA, status, OKAND"
	})
	void invalidValueInBodyIsRejected(final String resource, final String key, final String value, final String field, final String invalid) {
		post("/2281/NS/errands/" + ERRAND_ID + "/" + resource, Map.of(key, value, field, invalid), field);
	}

	private void post(final String path, final Map<String, Object> body, final String violatedField) {
		webTestClient.post().uri(path).contentType(APPLICATION_JSON).bodyValue(body).exchange()
			.expectStatus().isBadRequest()
			.expectBody().jsonPath("$.violations.length()").isEqualTo(1)
			.jsonPath("$.violations[0].field").value(String.class, field -> assertThat(field).endsWith(violatedField));
	}
}
