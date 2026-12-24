package se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.api;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.api.model.Sotningsobjekt;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.ERRAND_ID;

class SotningsobjektResourceTest extends AbstractResourceTest {

	private static final String OBJEKT_ID = UUID.randomUUID().toString();
	private static final String PATH = "/2281/EGENSOTNING/errands/" + ERRAND_ID + "/sotningsobjekt";

	@Test
	void create() {
		final var request = Sotningsobjekt.create().withTyp("Kamin").withTillverkningsar(1998);
		when(sotningsobjektService.create("2281", "EGENSOTNING", ERRAND_ID, request)).thenReturn(OBJEKT_ID);

		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(request).exchange()
			.expectStatus().isCreated()
			.expectHeader().location(PATH + "/" + OBJEKT_ID);
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"{}", "{\"typ\": \" \"}", "{\"typ\": \"Kamin\", \"id\": \"satt-av-klient\"}", "{\"typ\": \"Kamin\", \"created\": \"2026-01-01T00:00:00Z\"}"
	})
	void createWithInvalidBody(final String body) {
		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(body).exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(sotningsobjektService);
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"/1/EGENSOTNING/errands/" + ERRAND_ID, "/2281/fel.namn/errands/" + ERRAND_ID, "/2281/EGENSOTNING/errands/fel"
	})
	void createWithInvalidPath(final String path) {
		webTestClient.post().uri(path + "/sotningsobjekt").contentType(APPLICATION_JSON).bodyValue(Sotningsobjekt.create().withTyp("Kamin")).exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(sotningsobjektService);
	}

	@Test
	void list() {
		when(sotningsobjektService.readAll("2281", "EGENSOTNING", ERRAND_ID)).thenReturn(List.of(Sotningsobjekt.create().withTyp("Kamin"), Sotningsobjekt.create().withTyp("Vedspis")));

		webTestClient.get().uri(PATH).exchange()
			.expectStatus().isOk()
			.expectBody()
			.jsonPath("$.length()").isEqualTo(2)
			.jsonPath("$[1].typ").isEqualTo("Vedspis");
	}

	@Test
	void read() {
		when(sotningsobjektService.read("2281", "EGENSOTNING", ERRAND_ID, OBJEKT_ID)).thenReturn(Sotningsobjekt.create().withId(OBJEKT_ID).withSotningsintervallVeckor(8));

		webTestClient.get().uri(PATH + "/" + OBJEKT_ID).exchange()
			.expectStatus().isOk()
			.expectBody()
			.jsonPath("$.id").isEqualTo(OBJEKT_ID)
			.jsonPath("$.sotningsintervallVeckor").isEqualTo(8);
	}

	@Test
	void readMissing() {
		when(sotningsobjektService.read("2281", "EGENSOTNING", ERRAND_ID, OBJEKT_ID)).thenThrow(Problem.valueOf(NOT_FOUND, "finns inte"));

		webTestClient.get().uri(PATH + "/" + OBJEKT_ID).exchange()
			.expectStatus().isNotFound()
			.expectBody().jsonPath("$.detail").isEqualTo("finns inte");
	}

	@Test
	void update() {
		final var patch = Sotningsobjekt.create().withFabrikat("CTC");

		webTestClient.patch().uri(PATH + "/" + OBJEKT_ID).contentType(APPLICATION_JSON).bodyValue(patch).exchange()
			.expectStatus().isNoContent();

		verify(sotningsobjektService).update("2281", "EGENSOTNING", ERRAND_ID, OBJEKT_ID, patch);
	}

	@Test
	void delete() {
		webTestClient.delete().uri(PATH + "/" + OBJEKT_ID).exchange()
			.expectStatus().isNoContent();

		verify(sotningsobjektService).delete("2281", "EGENSOTNING", ERRAND_ID, OBJEKT_ID);
	}

	@Test
	void deleteWithInvalidObjektId() {
		webTestClient.delete().uri(PATH + "/fel").exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(sotningsobjektService);
	}
}
