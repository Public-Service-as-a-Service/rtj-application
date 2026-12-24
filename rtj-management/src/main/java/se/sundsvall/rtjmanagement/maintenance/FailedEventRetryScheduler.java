package se.sundsvall.rtjmanagement.maintenance;

import java.time.Duration;
import java.time.Instant;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.modulith.events.FailedEventPublications;
import org.springframework.modulith.events.ResubmissionOptions;
import org.springframework.stereotype.Component;
import se.sundsvall.dept44.scheduling.Dept44Scheduled;

/**
 * Kör om händelser vars lyssnare misslyckats, till exempel ett mejl som inte kunde skickas för att
 * messaging-tjänsten låg nere. Lyssnaren ska låta felet gå vidare — då markerar Spring Modulith händelsen
 * som misslyckad i {@code event_publication}, och den körs om här tills den lyckas eller blivit för gammal.
 *
 * Åldersgränsen gör att händelser som aldrig kan lyckas inte körs om för evigt, och att sökande inte får
 * mejl om sådant som hände för länge sedan.
 */
@Component
class FailedEventRetryScheduler {

	// Filtret tillämpas först efter hämtningen, så gränsen måste rymma även händelser som är för gamla.
	private static final int MAX_EVENTS_PER_RUN = 1000;

	private final FailedEventPublications failedEvents;
	private final Duration maxAge;

	FailedEventRetryScheduler(final FailedEventPublications failedEvents, @Value("${scheduler.failed-event-retry.max-age}") final Duration maxAge) {
		this.failedEvents = failedEvents;
		this.maxAge = maxAge;
	}

	@Dept44Scheduled(cron = "${scheduler.failed-event-retry.cron}",
		name = "${scheduler.failed-event-retry.name}",
		lockAtMostFor = "${scheduler.failed-event-retry.shedlock-lock-at-most-for}",
		maximumExecutionTime = "${scheduler.failed-event-retry.maximum-execution-time}")
	void retryFailedEvents() {
		final var oldest = Instant.now().minus(maxAge);
		failedEvents.resubmit(ResubmissionOptions.defaults()
			.withBatchSize(MAX_EVENTS_PER_RUN)
			.withMaxInFlight(MAX_EVENTS_PER_RUN)
			.withFilter(event -> event.getPublicationDate().isAfter(oldest)));
	}
}
