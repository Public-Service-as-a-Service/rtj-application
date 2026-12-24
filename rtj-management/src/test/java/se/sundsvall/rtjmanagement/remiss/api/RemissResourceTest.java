package se.sundsvall.rtjmanagement.remiss.api;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.remiss.api.model.Remiss;
import se.sundsvall.rtjmanagement.remiss.api.model.RemissResponseRequest;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static org.springframework.http.MediaType.APPLICATION_JSON;

class RemissResourceTest extends AbstractResourceTest {

	private static final String ERRAND_ID = UUID.randomUUID().toString();
	private static final String ID = UUID.randomUUID().toString();
	private static final String PATH = "/2281/EGENSOTNING/errands/" + ERRAND_ID + "/remisser";

	@Test
	void create() {
		final var request = Remiss.create().withInstans("POLIS");
		when(remissService.create("2281", "EGENSOTNING", ERRAND_ID, request)).thenReturn(ID);

		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(request).exchange()
			.expectStatus().isCreated()
			.expectHeader().location(PATH + "/" + ID);
	}

	@Test
	void createWithInvalidBody() {
		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(Remiss.create().withInstans("OKAND")).exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(remissService);
	}

	@Test
	void readAll() {
		when(remissService.readAll("2281", "EGENSOTNING", ERRAND_ID)).thenReturn(List.of(Remiss.create().withInstans("POLIS")));

		webTestClient.get().uri(PATH).exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$.length()").isEqualTo(1).jsonPath("$[0].instans").isEqualTo("POLIS");
	}

	@Test
	void read() {
		when(remissService.read("2281", "EGENSOTNING", ERRAND_ID, ID)).thenReturn(Remiss.create().withInstans("POLIS"));

		webTestClient.get().uri(PATH + "/" + ID).exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$.instans").isEqualTo("POLIS");
	}

	@Test
	void readMissing() {
		when(remissService.read("2281", "EGENSOTNING", ERRAND_ID, ID)).thenThrow(Problem.valueOf(NOT_FOUND, "finns inte"));

		webTestClient.get().uri(PATH + "/" + ID).exchange()
			.expectStatus().isNotFound()
			.expectBody().jsonPath("$.detail").isEqualTo("finns inte");
	}

	@Test
	void readWithInvalidId() {
		webTestClient.get().uri(PATH + "/fel").exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(remissService);
	}

	@Test
	void delete() {
		webTestClient.delete().uri(PATH + "/" + ID).exchange()
			.expectStatus().isNoContent();

		verify(remissService).delete("2281", "EGENSOTNING", ERRAND_ID, ID);
	}

	@Test
	void registerResponse() {
		webTestClient.post().uri(PATH + "/" + ID + "/response").contentType(APPLICATION_JSON).bodyValue(new RemissResponseRequest("Ingen erinran")).exchange()
			.expectStatus().isNoContent();

		verify(remissService).registerResponse("2281", "EGENSOTNING", ERRAND_ID, ID, "Ingen erinran");
	}
}
