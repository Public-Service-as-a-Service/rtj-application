package se.sundsvall.rtjmanagement.stakeholders.api;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.stakeholders.api.model.ContactChannel;
import se.sundsvall.rtjmanagement.stakeholders.api.model.Stakeholder;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static org.springframework.http.MediaType.APPLICATION_JSON;

class StakeholderResourceTest extends AbstractResourceTest {

	private static final String ERRAND_ID = UUID.randomUUID().toString();
	private static final String ID = UUID.randomUUID().toString();
	private static final String PATH = "/2281/EGENSOTNING/errands/" + ERRAND_ID + "/stakeholders";

	@Test
	void create() {
		final var request = Stakeholder.create().withRole("APPLICANT");
		when(stakeholderService.create("2281", "EGENSOTNING", ERRAND_ID, request)).thenReturn(ID);

		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(request).exchange()
			.expectStatus().isCreated()
			.expectHeader().location(PATH + "/" + ID);
	}

	@Test
	void createWithInvalidBody() {
		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(Stakeholder.create().withFirstName("Anna")).exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(stakeholderService);
	}

	@Test
	void readAll() {
		when(stakeholderService.readAll("2281", "EGENSOTNING", ERRAND_ID)).thenReturn(List.of(Stakeholder.create().withRole("APPLICANT")));

		webTestClient.get().uri(PATH).exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$.length()").isEqualTo(1).jsonPath("$[0].role").isEqualTo("APPLICANT");
	}

	@Test
	void read() {
		when(stakeholderService.read("2281", "EGENSOTNING", ERRAND_ID, ID)).thenReturn(Stakeholder.create().withRole("APPLICANT"));

		webTestClient.get().uri(PATH + "/" + ID).exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$.role").isEqualTo("APPLICANT");
	}

	@Test
	void readMissing() {
		when(stakeholderService.read("2281", "EGENSOTNING", ERRAND_ID, ID)).thenThrow(Problem.valueOf(NOT_FOUND, "finns inte"));

		webTestClient.get().uri(PATH + "/" + ID).exchange()
			.expectStatus().isNotFound()
			.expectBody().jsonPath("$.detail").isEqualTo("finns inte");
	}

	@Test
	void readWithInvalidId() {
		webTestClient.get().uri(PATH + "/fel").exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(stakeholderService);
	}

	@Test
	void delete() {
		webTestClient.delete().uri(PATH + "/" + ID).exchange()
			.expectStatus().isNoContent();

		verify(stakeholderService).delete("2281", "EGENSOTNING", ERRAND_ID, ID);
	}

	@Test
	void update() {
		final var request = Stakeholder.create().withCity("Sundsvall");

		webTestClient.patch().uri(PATH + "/" + ID).contentType(APPLICATION_JSON).bodyValue(request).exchange()
			.expectStatus().isNoContent();

		verify(stakeholderService).update("2281", "EGENSOTNING", ERRAND_ID, ID, request);
	}

	@Test
	void createWithContactChannelWithoutKey() {
		final var request = Stakeholder.create().withRole("APPLICANT").withContactChannels(List.of(ContactChannel.create().withValue("070-1740605")));

		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(request).exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(stakeholderService);
	}
}
