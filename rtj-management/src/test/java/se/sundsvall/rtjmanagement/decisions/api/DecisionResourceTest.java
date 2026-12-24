package se.sundsvall.rtjmanagement.decisions.api;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.decisions.api.model.Decision;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static org.springframework.http.MediaType.APPLICATION_JSON;

class DecisionResourceTest extends AbstractResourceTest {

	private static final String ERRAND_ID = UUID.randomUUID().toString();
	private static final String ID = UUID.randomUUID().toString();
	private static final String PATH = "/2281/EGENSOTNING/errands/" + ERRAND_ID + "/decisions";

	@Test
	void create() {
		final var request = Decision.create().withDecisionType("FINAL").withValue("APPROVED");
		when(decisionService.create("2281", "EGENSOTNING", ERRAND_ID, request)).thenReturn(ID);

		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(request).exchange()
			.expectStatus().isCreated()
			.expectHeader().location(PATH + "/" + ID);
	}

	@Test
	void createWithInvalidBody() {
		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(Decision.create().withDecisionType("FINAL")).exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(decisionService);
	}

	@Test
	void readAll() {
		when(decisionService.readAll("2281", "EGENSOTNING", ERRAND_ID)).thenReturn(List.of(Decision.create().withDecisionType("FINAL").withValue("APPROVED")));

		webTestClient.get().uri(PATH).exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$.length()").isEqualTo(1).jsonPath("$[0].value").isEqualTo("APPROVED");
	}

	@Test
	void read() {
		when(decisionService.read("2281", "EGENSOTNING", ERRAND_ID, ID)).thenReturn(Decision.create().withDecisionType("FINAL").withValue("APPROVED"));

		webTestClient.get().uri(PATH + "/" + ID).exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$.value").isEqualTo("APPROVED");
	}

	@Test
	void readMissing() {
		when(decisionService.read("2281", "EGENSOTNING", ERRAND_ID, ID)).thenThrow(Problem.valueOf(NOT_FOUND, "finns inte"));

		webTestClient.get().uri(PATH + "/" + ID).exchange()
			.expectStatus().isNotFound()
			.expectBody().jsonPath("$.detail").isEqualTo("finns inte");
	}

	@Test
	void readWithInvalidId() {
		webTestClient.get().uri(PATH + "/fel").exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(decisionService);
	}

	@Test
	void delete() {
		webTestClient.delete().uri(PATH + "/" + ID).exchange()
			.expectStatus().isNoContent();

		verify(decisionService).delete("2281", "EGENSOTNING", ERRAND_ID, ID);
	}
}
