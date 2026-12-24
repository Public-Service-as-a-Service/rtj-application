package se.sundsvall.rtjmanagement.permit.api;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.permit.api.model.Permit;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static org.springframework.http.MediaType.APPLICATION_JSON;

class PermitResourceTest extends AbstractResourceTest {

	private static final String ERRAND_ID = UUID.randomUUID().toString();
	private static final String ID = UUID.randomUUID().toString();
	private static final String PATH = "/2281/EGENSOTNING/errands/" + ERRAND_ID + "/permits";

	@Test
	void create() {
		final var request = Permit.create().withPermitType("BRANDFARLIG_VARA");
		when(permitService.issue("2281", "EGENSOTNING", ERRAND_ID, request)).thenReturn(ID);

		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(request).exchange()
			.expectStatus().isCreated()
			.expectHeader().location(PATH + "/" + ID);
	}

	@Test
	void createWithInvalidBody() {
		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(Permit.create().withPermitType("OKAND_TYP")).exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(permitService);
	}

	@Test
	void readAll() {
		when(permitService.readAll("2281", "EGENSOTNING", ERRAND_ID)).thenReturn(List.of(Permit.create().withPermitType("BRANDFARLIG_VARA")));

		webTestClient.get().uri(PATH).exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$.length()").isEqualTo(1).jsonPath("$[0].permitType").isEqualTo("BRANDFARLIG_VARA");
	}

	@Test
	void read() {
		when(permitService.read("2281", "EGENSOTNING", ERRAND_ID, ID)).thenReturn(Permit.create().withPermitType("BRANDFARLIG_VARA"));

		webTestClient.get().uri(PATH + "/" + ID).exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$.permitType").isEqualTo("BRANDFARLIG_VARA");
	}

	@Test
	void readMissing() {
		when(permitService.read("2281", "EGENSOTNING", ERRAND_ID, ID)).thenThrow(Problem.valueOf(NOT_FOUND, "finns inte"));

		webTestClient.get().uri(PATH + "/" + ID).exchange()
			.expectStatus().isNotFound()
			.expectBody().jsonPath("$.detail").isEqualTo("finns inte");
	}

	@Test
	void readWithInvalidId() {
		webTestClient.get().uri(PATH + "/fel").exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(permitService);
	}

	@Test
	void delete() {
		webTestClient.delete().uri(PATH + "/" + ID).exchange()
			.expectStatus().isNoContent();

		verify(permitService).delete("2281", "EGENSOTNING", ERRAND_ID, ID);
	}

	@Test
	void revoke() {
		webTestClient.post().uri(PATH + "/" + ID + "/revoke").exchange()
			.expectStatus().isNoContent();

		verify(permitService).revoke("2281", "EGENSOTNING", ERRAND_ID, ID);
	}

	@Test
	void revokeAll() {
		webTestClient.post().uri(PATH + "/revoke").exchange()
			.expectStatus().isNoContent();

		verify(permitService).revokeAllForErrand("2281", "EGENSOTNING", ERRAND_ID);
	}
}
