package se.sundsvall.rtjmanagement.notes.api;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.notes.api.model.CreateNote;
import se.sundsvall.rtjmanagement.notes.api.model.Note;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.MediaType.APPLICATION_JSON;

class NoteResourceTest extends AbstractResourceTest {

	private static final String ERRAND_ID = UUID.randomUUID().toString();
	private static final String NOTE_ID = UUID.randomUUID().toString();
	private static final String PATH = "/2281/EGENSOTNING/errands/" + ERRAND_ID + "/notes";

	@Test
	void add() {
		final var request = new CreateNote("Ringde sökanden", "jane01doe");
		when(noteService.add("2281", "EGENSOTNING", ERRAND_ID, request)).thenReturn(NOTE_ID);

		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(request).exchange()
			.expectStatus().isCreated()
			.expectHeader().location(PATH + "/" + NOTE_ID);
	}

	@Test
	void addWithInvalidErrandId() {
		webTestClient.post().uri("/2281/EGENSOTNING/errands/fel/notes").contentType(APPLICATION_JSON).bodyValue(new CreateNote("text", "jane01doe")).exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(noteService);
	}

	@Test
	void list() {
		when(noteService.listForErrand("2281", "EGENSOTNING", ERRAND_ID)).thenReturn(List.of(Note.create().withId(NOTE_ID)));

		webTestClient.get().uri(PATH).exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$[0].id").isEqualTo(NOTE_ID);
	}

	@Test
	void read() {
		when(noteService.read("2281", "EGENSOTNING", ERRAND_ID, NOTE_ID)).thenReturn(Note.create().withBody("Ringde sökanden"));

		webTestClient.get().uri(PATH + "/" + NOTE_ID).exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$.body").isEqualTo("Ringde sökanden");
	}

	@Test
	void delete() {
		webTestClient.delete().uri(PATH + "/" + NOTE_ID).exchange()
			.expectStatus().isNoContent();

		verify(noteService).delete("2281", "EGENSOTNING", ERRAND_ID, NOTE_ID);
	}
}
