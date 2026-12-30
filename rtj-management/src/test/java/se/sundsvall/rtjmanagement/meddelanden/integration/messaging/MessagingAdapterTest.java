package se.sundsvall.rtjmanagement.meddelanden.integration.messaging;

import generated.se.sundsvall.messaging.EmailAttachment;
import generated.se.sundsvall.messaging.EmailRequest;
import generated.se.sundsvall.messaging.EmailSender;
import generated.se.sundsvall.messaging.MessageResult;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;
import se.sundsvall.rtjmanagement.meddelanden.integration.Utskick;
import se.sundsvall.rtjmanagement.meddelanden.integration.messaging.configuration.MessagingProperties;
import se.sundsvall.rtjmanagement.meddelanden.service.Epost;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MessagingAdapterTest {

	@Mock
	private MessagingClient client;

	@Mock
	private ObjectProvider<MessagingClient> provider;

	private MessagingAdapter adapter;

	@BeforeEach
	void setUp() {
		adapter = new MessagingAdapter(provider, new MessagingProperties("https://messaging.test", 5, 30));
		when(provider.getObject()).thenReturn(client);
	}

	@Test
	void emailWithoutAttachments() {
		final var request = request();
		when(client.sendEmail("2281", request)).thenReturn(new MessageResult().messageId("id-1"));

		assertThat(adapter.skickaEpost(utskick(List.of()))).contains("id-1");
	}

	@Test
	void emailWithAttachmentAndNoIdInTheAnswer() {
		final var request = request().attachments(List.of(new EmailAttachment().name("beslut.pdf").contentType("application/pdf").content("AQID")));
		when(client.sendEmail("2281", request)).thenReturn(new MessageResult());

		assertThat(adapter.skickaEpost(utskick(List.of(new Epost.Bilaga("beslut.pdf", "application/pdf", new byte[] {
			1, 2, 3
		}))))).isEmpty();
	}

	private static EmailRequest request() {
		return new EmailRequest().emailAddress("anna@example.org").subject("Beslut").message("Text").sender(new EmailSender().name("Förbundet").address("noreply@example.org"));
	}

	private static Utskick utskick(final List<Epost.Bilaga> bilagor) {
		return new Utskick("2281", "Förbundet", "noreply@example.org", new Epost("anna@example.org", "Beslut", "Text", bilagor));
	}
}
