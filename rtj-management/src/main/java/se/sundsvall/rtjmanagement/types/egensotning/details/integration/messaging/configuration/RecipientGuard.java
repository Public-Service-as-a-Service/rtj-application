package se.sundsvall.rtjmanagement.types.egensotning.details.integration.messaging.configuration;

import feign.Capability;
import feign.codec.Encoder;
import generated.se.sundsvall.messaging.EmailRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Last stop before a message leaves the service: outside production every recipient is replaced. It sits on the client
 * rather than where messages are written, so that new kinds of messages are covered too. The original recipient is
 * kept in the subject.
 */
public class RecipientGuard implements Capability {

	private static final Logger LOG = LoggerFactory.getLogger(RecipientGuard.class);

	private final MessagingProperties properties;

	public RecipientGuard(final MessagingProperties properties) {
		this.properties = properties;
	}

	@Override
	public Encoder enrich(final Encoder encoder) {
		return (object, bodyType, template) -> {
			if (object instanceof final EmailRequest email) {
				redirect(email);
			}
			encoder.encode(object, bodyType, template);
		};
	}

	private void redirect(final EmailRequest email) {
		if (properties.realRecipients() || properties.redirectEmailTo().equalsIgnoreCase(email.getEmailAddress())) {
			return;
		}
		LOG.info("Email redirected to the address of this environment");
		email.setSubject("[Till %s] %s".formatted(email.getEmailAddress(), email.getSubject()));
		email.setEmailAddress(properties.redirectEmailTo());
	}
}
