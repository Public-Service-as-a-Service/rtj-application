package se.sundsvall.rtjmanagement.statushistory.api;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.statushistory.api.model.StatusHistoryEntry;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class StatusHistoryResourceTest extends AbstractResourceTest {

	@Test
	void list() {
		final var errandId = UUID.randomUUID().toString();
		when(statusHistoryService.listForErrand("2281", "EGENSOTNING", errandId)).thenReturn(List.of(new StatusHistoryEntry("id", errandId, "REGISTERED", "DECIDED", "jane01doe", null)));

		webTestClient.get().uri("/2281/EGENSOTNING/errands/" + errandId + "/status-history").exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$[0].fromStatus").isEqualTo("REGISTERED").jsonPath("$[0].toStatus").isEqualTo("DECIDED");
	}

	@Test
	void listWithInvalidErrandId() {
		webTestClient.get().uri("/2281/EGENSOTNING/errands/fel/status-history").exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(statusHistoryService);
	}
}
