package se.sundsvall.rtjmanagement.maintenance;

import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.modulith.events.EventPublication;
import org.springframework.modulith.events.FailedEventPublications;
import org.springframework.modulith.events.ResubmissionOptions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class FailedEventRetrySchedulerTest {

	@Test
	void retriesOnlyEventsThatAreNotTooOld() {
		final var failedEvents = mock(FailedEventPublications.class);

		new FailedEventRetryScheduler(failedEvents, Duration.ofDays(3)).retryFailedEvents();

		final var options = ArgumentCaptor.forClass(ResubmissionOptions.class);
		verify(failedEvents).resubmit(options.capture());
		assertThat(options.getValue().getFilter()).accepts(publishedAgo(Duration.ofHours(71))).rejects(publishedAgo(Duration.ofHours(73)));
	}

	private static EventPublication publishedAgo(final Duration age) {
		final var event = mock(EventPublication.class);
		when(event.getPublicationDate()).thenReturn(Instant.now().minus(age));
		return event;
	}
}
