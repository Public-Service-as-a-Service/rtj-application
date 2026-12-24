package se.sundsvall.rtjmanagement.conversation.api;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.conversation.api.model.CreateMessage;
import se.sundsvall.rtjmanagement.conversation.api.model.Message;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.MediaType.APPLICATION_JSON;

class MessageResourceTest extends AbstractResourceTest {

	private static final String ERRAND_ID = UUID.randomUUID().toString();
	private static final String ID = UUID.randomUUID().toString();
	private static final String PATH = "/2281/EGENSOTNING/errands/" + ERRAND_ID + "/messages";

	@Test
	void post() {
		final var request = new CreateMessage("OUTBOUND", "Komplettera gärna", "jane01doe");
		when(messageService.post("2281", "EGENSOTNING", ERRAND_ID, request)).thenReturn(ID);

		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(request).exchange()
			.expectStatus().isCreated()
			.expectHeader().location(PATH + "/" + ID);
	}

	@Test
	void postWithUnknownDirection() {
		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(new CreateMessage("SIDLEDES", "Text", "jane01doe")).exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(messageService);
	}

	@Test
	void list() {
		when(messageService.listForErrand("2281", "EGENSOTNING", ERRAND_ID)).thenReturn(List.of(Message.create().withBody("Hej")));

		webTestClient.get().uri(PATH).exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$[0].body").isEqualTo("Hej");
	}
}
