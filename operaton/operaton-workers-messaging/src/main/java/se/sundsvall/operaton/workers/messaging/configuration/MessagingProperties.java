package se.sundsvall.operaton.workers.messaging.configuration;

import org.springframework.boot.context.properties.ConfigurationProperties;

import static org.springframework.util.StringUtils.hasText;

/**
 * Settings for the Messaging API. The service refuses to start unless it is clear who receives what it sends: the real
 * recipients (production) or one fixed address (every other environment).
 *
 * @param connectTimeout  seconds
 * @param readTimeout     seconds
 * @param realRecipients  true only in production
 * @param redirectEmailTo every email goes to this address instead of to its recipient
 * @param redirectSmsTo   every SMS goes to this number instead. Blank means that SMS is refused.
 */
@ConfigurationProperties("integration.messaging")
public record MessagingProperties(int connectTimeout, int readTimeout, boolean realRecipients, String redirectEmailTo, String redirectSmsTo) {

	public MessagingProperties {
		if (realRecipients && (hasText(redirectEmailTo) || hasText(redirectSmsTo))) {
			throw new IllegalArgumentException("integration.messaging: real-recipients är true, så utskicken får inte samtidigt omdirigeras. Ta bort EPOST_OMDIRIGERAS_TILL och SMS_OMDIRIGERAS_TILL.");
		}
		if (!realRecipients && !hasText(redirectEmailTo)) {
			throw new IllegalArgumentException("integration.messaging: ange EPOST_OMDIRIGERAS_TILL. Bara produktion får skicka till riktiga mottagare.");
		}
	}
}
