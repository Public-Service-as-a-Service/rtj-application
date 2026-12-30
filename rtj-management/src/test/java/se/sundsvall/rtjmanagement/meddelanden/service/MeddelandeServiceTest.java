package se.sundsvall.rtjmanagement.meddelanden.service;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import se.sundsvall.rtjmanagement.forbund.Forbund;
import se.sundsvall.rtjmanagement.meddelanden.integration.Meddelandeadapter;
import se.sundsvall.rtjmanagement.meddelanden.integration.Utskick;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.assertThatIllegalStateException;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.MEDELPAD;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.PROVFORBUND;

class MeddelandeServiceTest {

	private static final String OWN = "utvecklare@example.com";
	private static final String REAL = "registrator@example.org";

	private static final MeddelandeProperties TEST = new MeddelandeProperties(false, OWN, false, null);
	private static final MeddelandeProperties PRODUCTION = new MeddelandeProperties(true, null, false, null);

	private final RecordingAdapter messaging = new RecordingAdapter("messaging", List.of());
	private final RecordingAdapter smtp = new RecordingAdapter("smtp", List.of());

	@Test
	void theFileOfTheForbundDecidesHowEmailIsSentAndByWhom() {
		final var epost = new Epost(REAL, "Beslut", "Text", List.of(new Epost.Bilaga("beslut.pdf", "application/pdf", new byte[1])));

		assertThat(service(PRODUCTION, MEDELPAD).skickaEpost("2281", epost)).contains("id-messaging");
		assertThat(service(PRODUCTION, PROVFORBUND).skickaEpost("2380", epost)).contains("id-smtp");

		assertThat(messaging.sent).containsExactly(new Utskick("2281", "Räddningstjänsten Medelpad", "noreply@sundsvall.se", epost));
		assertThat(smtp.sent).containsExactly(new Utskick("2380", "Räddningstjänsten Provbygden", "noreply@provbygden.example", epost));
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"messaging", "smtp"
	})
	void everyAdapterOnlyReachesTheOwnAddressOutsideProduction(final String adapter) {
		service(new MeddelandeProperties(false, OWN, true, adapter), MEDELPAD).skickaEpost("2281", new Epost(REAL, "Beslut", "Text"));

		assertThat(List.of(messaging, smtp)).filteredOn(a -> a.namn().equals(adapter)).singleElement()
			.satisfies(a -> assertThat(a.sent).extracting(Utskick::epost).containsExactly(new Epost(OWN, "[Till registrator@example.org] Beslut", "Text")));
	}

	@Test
	void emailToTheOwnAddressIsLeftAsItIs() {
		service(TEST, MEDELPAD).skickaEpost("2281", new Epost("Utvecklare@example.com", "Beslut", "Text"));

		assertThat(messaging.sent).extracting(Utskick::epost).containsExactly(new Epost("Utvecklare@example.com", "Beslut", "Text"));
	}

	@Test
	void theSubjectCannotAddHeaders() {
		service(PRODUCTION, MEDELPAD).skickaEpost("2281", new Epost(REAL, "Beslut\r\nBcc: annan@example.org", "Rad 1\nRad 2"));

		assertThat(messaging.sent).extracting(Utskick::epost).containsExactly(new Epost(REAL, "Beslut Bcc: annan@example.org", "Rad 1\nRad 2"));
	}

	@Test
	void doesNotStartWithAnUnknownOrIncompleteAdapter() {
		assertThatIllegalStateException().isThrownBy(() -> service(new MeddelandeProperties(false, OWN, true, "brevduva"), MEDELPAD))
			.withMessage("Meddelanden kan inte skickas med brevduva. Välj något av messaging, smtp");

		final var incomplete = new RecordingAdapter("smtp", List.of("SMTP_HOST saknas"));
		assertThatIllegalStateException().isThrownBy(() -> new MeddelandeService(List.of(messaging, incomplete), TEST, PROVFORBUND))
			.withMessage("Meddelanden kan inte skickas med smtp: SMTP_HOST saknas");
		// En adapter som inte används behöver inga inställningar.
		assertThat(new MeddelandeService(List.of(messaging, incomplete), TEST, MEDELPAD)).isNotNull();
	}

	@Test
	void settingsMustSayWhoReceivesMessages() {
		assertThatIllegalArgumentException().isThrownBy(() -> new MeddelandeProperties(false, " ", false, null)).withMessageContaining("EPOST_OMDIRIGERAS_TILL");
		assertThatIllegalArgumentException().isThrownBy(() -> new MeddelandeProperties(true, OWN, false, null)).withMessageContaining("EPOST_OMDIRIGERAS_TILL");
	}

	private MeddelandeService service(final MeddelandeProperties properties, final Forbund forbund) {
		return new MeddelandeService(List.of(messaging, smtp), properties, forbund);
	}

	private record RecordingAdapter(String namn, List<String> fel, List<Utskick> sent)
		implements
		Meddelandeadapter {

		RecordingAdapter(final String namn, final List<String> fel) {
			this(namn, fel, new ArrayList<>());
		}

		@Override
		public Optional<String> skickaEpost(final Utskick utskick) {
			sent.add(utskick);
			return Optional.of("id-" + namn);
		}
	}
}
