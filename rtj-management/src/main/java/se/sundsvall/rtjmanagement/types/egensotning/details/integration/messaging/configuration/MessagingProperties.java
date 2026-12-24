package se.sundsvall.rtjmanagement.types.egensotning.details.integration.messaging.configuration;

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
 */
@ConfigurationProperties("integration.messaging")
public record MessagingProperties(int connectTimeout, int readTimeout, boolean realRecipients, String redirectEmailTo) {

	public MessagingProperties {
		if (realRecipients && hasText(redirectEmailTo)) {
			throw new IllegalArgumentException("integration.messaging: real-recipients är true, så utskicken får inte samtidigt omdirigeras. Ta bort EPOST_OMDIRIGERAS_TILL.");
		}
		if (!realRecipients && !hasText(redirectEmailTo)) {
			throw new IllegalArgumentException("integration.messaging: ange EPOST_OMDIRIGERAS_TILL. Bara produktion får skicka till riktiga mottagare.");
		}
	}
}
