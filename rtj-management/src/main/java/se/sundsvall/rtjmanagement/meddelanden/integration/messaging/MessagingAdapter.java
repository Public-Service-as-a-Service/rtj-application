package se.sundsvall.rtjmanagement.meddelanden.integration.messaging;

import generated.se.sundsvall.messaging.EmailAttachment;
import generated.se.sundsvall.messaging.EmailRequest;
import generated.se.sundsvall.messaging.EmailSender;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;
import se.sundsvall.rtjmanagement.meddelanden.integration.Meddelandeadapter;
import se.sundsvall.rtjmanagement.meddelanden.integration.Utskick;
import se.sundsvall.rtjmanagement.meddelanden.integration.messaging.configuration.MessagingProperties;

import static org.springframework.util.StringUtils.hasText;

/** Sundsvalls Messaging, genom WSO2. */
@Component
class MessagingAdapter implements Meddelandeadapter {

	/** Hämtas först när något skickas, eftersom klienten inte går att skapa utan adress. */
	private final ObjectProvider<MessagingClient> client;
	private final MessagingProperties properties;

	MessagingAdapter(final ObjectProvider<MessagingClient> client, final MessagingProperties properties) {
		this.client = client;
		this.properties = properties;
	}

	@Override
	public String namn() {
		return "messaging";
	}

	@Override
	public List<String> fel() {
		return hasText(properties.url()) ? List.of() : List.of("MESSAGING_URL saknas");
	}

	@Override
	public Optional<String> skickaEpost(final Utskick utskick) {
		final var epost = utskick.epost();
		final var request = new EmailRequest()
			.emailAddress(epost.mottagare())
			.subject(epost.amne())
			.message(epost.text())
			.sender(new EmailSender().name(utskick.avsandarnamn()).address(utskick.avsandaradress()));
		epost.bilagor().forEach(bilaga -> request.addAttachmentsItem(new EmailAttachment()
			.name(bilaga.namn())
			.contentType(bilaga.contentType())
			.content(Base64.getEncoder().encodeToString(bilaga.innehall()))));

		return Optional.ofNullable(client.getObject().sendEmail(utskick.municipalityId(), request).getMessageId());
	}
}
