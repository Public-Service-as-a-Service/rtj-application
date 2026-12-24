package se.sundsvall.rtjmanagement.notifications.service.event;

import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.notifications.api.model.Notification;
import se.sundsvall.rtjmanagement.notifications.service.NotificationService;
import se.sundsvall.rtjmanagement.shared.NotificationRequest;

import static org.assertj.core.api.Assertions.assertThatNoException;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class NotificationEventListenerTest {

	private static final NotificationRequest EVENT = new NotificationRequest("2281", "NS", "errand-1", "jane01doe", "anna", "CREATE", "ERRAND", "Nytt ärende");
	private static final Notification NOTIFICATION = Notification.create().withOwnerId("jane01doe").withCreatedBy("anna").withType("CREATE").withSubType("ERRAND").withDescription("Nytt ärende");

	private final NotificationService service = mock();
	private final NotificationEventListener listener = new NotificationEventListener(service);

	@Test
	void createsNotification() {
		listener.onNotificationRequested(EVENT);

		verify(service).create("2281", "NS", "errand-1", NOTIFICATION);
	}

	@Test
	void failureDoesNotStopTheCaller() {
		when(service.create("2281", "NS", "errand-1", NOTIFICATION)).thenThrow(new IllegalStateException("trasig"));

		assertThatNoException().isThrownBy(() -> listener.onNotificationRequested(EVENT));
		verify(service).create("2281", "NS", "errand-1", NOTIFICATION);
	}
}
