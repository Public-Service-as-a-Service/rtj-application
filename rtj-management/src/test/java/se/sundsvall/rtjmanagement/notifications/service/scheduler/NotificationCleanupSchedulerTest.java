package se.sundsvall.rtjmanagement.notifications.service.scheduler;

import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import se.sundsvall.rtjmanagement.notifications.integration.db.NotificationRepository;

import static java.time.temporal.ChronoUnit.SECONDS;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class NotificationCleanupSchedulerTest {

	@Test
	void deletesExpiredUntilNow() {
		final var repository = mock(NotificationRepository.class);

		new NotificationCleanupScheduler(repository).cleanupExpiredNotifications();

		final var cutoff = ArgumentCaptor.forClass(OffsetDateTime.class);
		verify(repository).deleteByExpiresBefore(cutoff.capture());
		assertThat(cutoff.getValue()).isCloseTo(OffsetDateTime.now(), within(5, SECONDS));
	}
}
