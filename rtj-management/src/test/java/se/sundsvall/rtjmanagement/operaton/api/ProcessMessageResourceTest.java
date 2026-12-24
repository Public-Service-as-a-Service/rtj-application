package se.sundsvall.rtjmanagement.operaton.api;

import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.AbstractResourceTest;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.http.MediaType.APPLICATION_JSON;

class ProcessMessageResourceTest extends AbstractResourceTest {

	private static final String ERRAND_ID = UUID.randomUUID().toString();
	private static final String PATH = "/2281/EGENSOTNING/errands/" + ERRAND_ID + "/process-messages";

	@Test
	void send() {
		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(Map.of("messageName", "Beslut", "variables", Map.of("decision", "APPROVE"))).exchange()
			.expectStatus().isNoContent();

		verify(processService).correlateMessage("2281", "Beslut", ERRAND_ID, Map.of("decision", "APPROVE"));
	}

	@Test
	void sendWithoutMessageName() {
		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(Map.of("variables", Map.of())).exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(processService);
	}
}
