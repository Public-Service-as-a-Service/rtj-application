package se.sundsvall.rtjmanagement.notifications.api;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Sort;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.notifications.api.model.Notification;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.MediaType.APPLICATION_JSON;

class NotificationResourceTest extends AbstractResourceTest {

	private static final String ERRAND_ID = UUID.randomUUID().toString();
	private static final String ID = UUID.randomUUID().toString();
	private static final String PATH = "/2281/EGENSOTNING/errands/" + ERRAND_ID + "/notifications";

	@Test
	void create() {
		final var request = notification();
		when(notificationService.create("2281", "EGENSOTNING", ERRAND_ID, request)).thenReturn(ID);

		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(request).exchange()
			.expectStatus().isCreated()
			.expectHeader().location(PATH + "/" + ID);
	}

	@Test
	void createWithUnknownType() {
		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(notification().withType("OKAND")).exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(notificationService);
	}

	@Test
	void readByErrand() {
		when(notificationService.readAllByErrand("2281", "EGENSOTNING", ERRAND_ID, Sort.by("created"))).thenReturn(List.of(notification()));

		webTestClient.get().uri(PATH + "?sort=created").exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$[0].ownerId").isEqualTo("jane01doe");
	}

	@Test
	void readByOwner() {
		when(notificationService.readAllByOwner("2281", "EGENSOTNING", "jane01doe", Sort.unsorted())).thenReturn(List.of(notification()));

		webTestClient.get().uri("/2281/EGENSOTNING/notifications?ownerId=jane01doe").exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$[0].ownerId").isEqualTo("jane01doe");
	}

	@Test
	void readByBlankOwner() {
		webTestClient.get().uri("/2281/EGENSOTNING/notifications?ownerId=").exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(notificationService);
	}

	@Test
	void read() {
		when(notificationService.read("2281", "EGENSOTNING", ERRAND_ID, ID)).thenReturn(notification());

		webTestClient.get().uri(PATH + "/" + ID).exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$.type").isEqualTo("CREATE");
	}

	@Test
	void update() {
		final var request = Notification.create().withAcknowledged(true);

		webTestClient.patch().uri(PATH + "/" + ID).contentType(APPLICATION_JSON).bodyValue(request).exchange()
			.expectStatus().isNoContent();

		verify(notificationService).update("2281", "EGENSOTNING", ERRAND_ID, ID, request);
	}

	@Test
	void acknowledgeAll() {
		webTestClient.put().uri(PATH + "/acknowledged").exchange()
			.expectStatus().isNoContent();

		verify(notificationService).acknowledgeAll("2281", "EGENSOTNING", ERRAND_ID);
	}

	@Test
	void delete() {
		webTestClient.delete().uri(PATH + "/" + ID).exchange()
			.expectStatus().isNoContent();

		verify(notificationService).delete("2281", "EGENSOTNING", ERRAND_ID, ID);
	}

	private static Notification notification() {
		return Notification.create().withOwnerId("jane01doe").withType("CREATE").withSubType("ERRAND").withDescription("Nytt ärende");
	}
}
