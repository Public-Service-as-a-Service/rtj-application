package se.sundsvall.rtjmanagement.types.egensotning.details.service;

import java.time.OffsetDateTime;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.meddelanden.service.Epost;
import se.sundsvall.rtjmanagement.meddelanden.service.MeddelandeService;
import se.sundsvall.rtjmanagement.shared.MessagePosted;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.MEDELPAD;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.PROVFORBUND;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.EMAIL;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.ERRAND_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.MUNICIPALITY_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.errand;

@ExtendWith(MockitoExtension.class)
class EgensotningMessageNotificationListenerTest {

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private MeddelandeService meddelandeService;

	private EgensotningMessageNotificationListener listener;

	@BeforeEach
	void setUp() {
		listener = new EgensotningMessageNotificationListener(errandRepository, meddelandeService, MEDELPAD);
	}

	@Test
	void outboundMessageNotifiesApplicant() {
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.of(errand("ONGOING")));

		listener.on(event("OUTBOUND"));

		final var email = ArgumentCaptor.forClass(Epost.class);
		verify(meddelandeService).skickaEpost(eq(MUNICIPALITY_ID), email.capture());
		assertThat(email.getValue().mottagare()).isEqualTo(EMAIL);
		assertThat(email.getValue().amne()).isEqualTo("Du har ett nytt meddelande om din ansökan om egensotning");
		assertThat(email.getValue().text()).isEqualTo("Hej! Du har fått ett nytt meddelande från Räddningstjänsten Medelpad i ditt ärende om egensotning. "
			+ "Logga in på Mina sidor för att läsa och svara. Hälsningar, Räddningstjänsten Medelpad.");
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = "INBOUND")
	void otherDirectionsAreIgnored(final String direction) {
		listener.on(event(direction));

		verifyNoInteractions(errandRepository, meddelandeService);
	}

	@Test
	void otherErrandTypesAndMissingErrandsAreIgnored() {
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.of(errand("ONGOING").withTypeSlug("ANNAN_TYP")), Optional.empty());

		listener.on(event("OUTBOUND"));
		listener.on(event("OUTBOUND"));

		verifyNoInteractions(meddelandeService);
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = " ")
	void missingEmailIsSkipped(final String email) {
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.of(errand("ONGOING").withApplicantEmail(email)));

		listener.on(event("OUTBOUND"));

		verifyNoInteractions(meddelandeService);
	}

	@Test
	void messagingFailureIsPropagatedForRetry() {
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.of(errand("ONGOING")));
		when(meddelandeService.skickaEpost(eq(MUNICIPALITY_ID), any())).thenThrow(new IllegalStateException("nere"));

		assertThatThrownBy(() -> listener.on(event("OUTBOUND"))).hasMessage("nere");
	}

	private static MessagePosted event(final String direction) {
		return new MessagePosted("meddelande-1", ERRAND_ID, direction, "handläggare-1", OffsetDateTime.parse("2026-01-01T10:00:00Z"));
	}

	@Test
	void emailNamesTheForbund() {
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.of(errand("ONGOING")));

		new EgensotningMessageNotificationListener(errandRepository, meddelandeService, PROVFORBUND).on(event("OUTBOUND"));

		final var email = ArgumentCaptor.forClass(Epost.class);
		verify(meddelandeService).skickaEpost(eq(MUNICIPALITY_ID), email.capture());
		assertThat(email.getValue().text()).contains("Räddningstjänsten Provbygden").doesNotContain("Medelpad");
	}
}
