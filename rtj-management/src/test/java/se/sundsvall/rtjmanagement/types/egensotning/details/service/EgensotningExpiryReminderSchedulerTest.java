package se.sundsvall.rtjmanagement.types.egensotning.details.service;

import generated.se.sundsvall.messaging.EmailRequest;
import generated.se.sundsvall.messaging.EmailSender;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.EgensotningDetailsRepository;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.model.EgensotningDetailsEntity;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.messaging.MessagingClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.CALLS_REAL_METHODS;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.MEDELPAD;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.PROVFORBUND;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.EMAIL;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.ERRAND_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.FASTIGHET;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.MUNICIPALITY_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.errand;

@ExtendWith(MockitoExtension.class)
class EgensotningExpiryReminderSchedulerTest {

	private static final LocalDate TODAY = LocalDate.of(2026, 12, 31);
	private static final LocalDate WINDOW_END = LocalDate.of(2027, 3, 31);

	@Mock
	private EgensotningDetailsRepository detailsRepository;

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private MessagingClient messagingClient;

	@Captor
	private ArgumentCaptor<EmailRequest> emailCaptor;

	private EgensotningExpiryReminderScheduler scheduler;

	@BeforeEach
	void setUp() {
		scheduler = new EgensotningExpiryReminderScheduler(detailsRepository, errandRepository, messagingClient, MEDELPAD, 90);
	}

	@Test
	void remindsAndMarksAsSent() {
		final var details = details(ERRAND_ID);
		due(details);
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.of(errand("DECIDED")));

		run();

		verify(messagingClient).sendEmail(eq(MUNICIPALITY_ID), emailCaptor.capture());
		assertThat(emailCaptor.getValue().getEmailAddress()).isEqualTo(EMAIL);
		assertThat(emailCaptor.getValue().getSubject()).isEqualTo("Påminnelse: ditt beslut om egensotning behöver förnyas");
		assertThat(emailCaptor.getValue().getMessage()).isEqualTo("Hej! Ditt beslut om egensotning för " + FASTIGHET + " upphör att gälla 2027-03-01. För att fortsätta sköta sotningen "
			+ "själv behöver du ansöka om förnyelse i god tid innan dess. Logga in på Mina sidor för att skicka in en ny ansökan. Hälsningar, Räddningstjänsten Medelpad.");
		assertThat(emailCaptor.getValue().getSender()).isEqualTo(new EmailSender().name("Räddningstjänsten Medelpad").address("noreply@sundsvall.se"));
		assertThat(details.getReminderSentAt()).isNotNull();
		verify(detailsRepository).save(details);
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = " ")
	void missingPropertyGetsGenericText(final String fastighet) {
		due(details(ERRAND_ID).withFastighetsbeteckning(fastighet));
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.of(errand("DECIDED")));

		run();

		verify(messagingClient).sendEmail(eq(MUNICIPALITY_ID), emailCaptor.capture());
		assertThat(emailCaptor.getValue().getMessage()).contains("egensotning för din fastighet upphör");
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = " ")
	void missingEmailIsSkippedAndNotMarkedAsSent(final String email) {
		final var details = details(ERRAND_ID);
		due(details);
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.of(errand("DECIDED").withApplicantEmail(email)));

		run();

		assertNotSent(details);
		verifyNoInteractions(messagingClient);
	}

	@Test
	void missingErrandIsSkipped() {
		final var details = details(ERRAND_ID);
		due(details);
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.empty());

		run();

		assertNotSent(details);
		verifyNoInteractions(messagingClient);
	}

	@Test
	void failedEmailIsRetriedNextTimeAndDoesNotStopTheRest() {
		final var failing = details(ERRAND_ID);
		final var working = details("errand-2");
		due(failing, working);
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.of(errand("DECIDED").withMunicipalityId("2262")));
		when(errandRepository.findById("errand-2")).thenReturn(Optional.of(errand("DECIDED")));
		when(messagingClient.sendEmail(eq("2262"), any())).thenThrow(new IllegalStateException("nere"));

		run();

		assertThat(failing.getReminderSentAt()).isNull();
		verify(detailsRepository, never()).save(failing);
		assertThat(working.getReminderSentAt()).isNotNull();
		verify(detailsRepository).save(working);
	}

	private void assertNotSent(final EgensotningDetailsEntity details) {
		assertThat(details.getReminderSentAt()).isNull();
		verify(detailsRepository, never()).save(any());
	}

	private void due(final EgensotningDetailsEntity... details) {
		when(detailsRepository.findByValidUntilBetweenAndReminderSentAtIsNull(TODAY, WINDOW_END)).thenReturn(List.of(details));
	}

	private void run() {
		final var zone = ZoneId.systemDefault();
		try (final var clock = mockStatic(LocalDate.class, CALLS_REAL_METHODS)) {
			clock.when(() -> LocalDate.now(zone)).thenReturn(TODAY);
			scheduler.sendExpiryReminders();
		}
	}

	private static EgensotningDetailsEntity details(final String errandId) {
		return EgensotningDetailsEntity.create().withErrandId(errandId).withFastighetsbeteckning(FASTIGHET).withValidUntil(LocalDate.of(2027, 3, 1));
	}

	@Test
	void emailNamesTheForbund() {
		scheduler = new EgensotningExpiryReminderScheduler(detailsRepository, errandRepository, messagingClient, PROVFORBUND, 90);
		due(details(ERRAND_ID));
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.of(errand("DECIDED")));

		run();

		verify(messagingClient).sendEmail(eq(MUNICIPALITY_ID), emailCaptor.capture());
		assertThat(emailCaptor.getValue().getMessage()).contains("Räddningstjänsten Provbygden").doesNotContain("Medelpad");
	}
}
