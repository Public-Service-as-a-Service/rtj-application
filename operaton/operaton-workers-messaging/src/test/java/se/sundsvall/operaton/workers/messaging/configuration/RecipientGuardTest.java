package se.sundsvall.operaton.workers.messaging.configuration;

import feign.Feign;
import feign.RequestLine;
import feign.Response;
import feign.codec.EncodeException;
import generated.se.sundsvall.messaging.EmailRequest;
import generated.se.sundsvall.messaging.SmsRequest;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.InMemoryClientRegistrationRepository;
import org.springframework.security.oauth2.core.AuthorizationGrantType;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class RecipientGuardTest {

	private static final String OWN = "utvecklare@example.com";
	private static final String REAL = "registrator@example.org";

	interface TestApi {
		@RequestLine("POST /test")
		String send(Object request);
	}

	@Test
	void emailIsRedirectedAndKeepsTheRealRecipientInTheSubject() {
		final var email = email(REAL);

		assertThat(send(new MessagingProperties(3, 7, false, OWN, null), email)).isEqualTo(OWN);
		assertThat(email.getSubject()).isEqualTo("[Till registrator@example.org] Beslut");
	}

	@Test
	void emailToTheOwnAddressIsLeftAsItIs() {
		final var email = email(OWN);

		assertThat(send(new MessagingProperties(3, 7, false, OWN, null), email)).isEqualTo(OWN);
		assertThat(email.getSubject()).isEqualTo("Beslut");
	}

	@Test
	void emailReachesItsRecipientInProduction() {
		final var email = email(REAL);

		assertThat(send(new MessagingProperties(3, 7, true, null, null), email)).isEqualTo(REAL);
		assertThat(email.getSubject()).isEqualTo("Beslut");
	}

	@Test
	void smsIsRedirectedOnlyToAnOwnNumber() {
		final var sms = new SmsRequest().mobileNumber("+46701111111");
		assertThat(send(new MessagingProperties(3, 7, false, OWN, "+46702222222"), sms)).isEqualTo("+46702222222");

		final var blocked = new MessagingProperties(3, 7, false, OWN, null);
		final var other = new SmsRequest().mobileNumber("+46701111111");
		assertThatThrownBy(() -> send(blocked, other)).isInstanceOf(EncodeException.class).hasMessageContaining("SMS_OMDIRIGERAS_TILL");
	}

	@Test
	void smsReachesItsRecipientInProduction() {
		assertThat(send(new MessagingProperties(3, 7, true, null, null), new SmsRequest().mobileNumber("+46701111111"))).isEqualTo("+46701111111");
	}

	@Test
	void settingsMustSayWhoReceivesMessages() {
		assertThatThrownBy(() -> new MessagingProperties(3, 7, false, " ", null)).isInstanceOf(IllegalArgumentException.class).hasMessageContaining("EPOST_OMDIRIGERAS_TILL");
		assertThatThrownBy(() -> new MessagingProperties(3, 7, true, OWN, null)).isInstanceOf(IllegalArgumentException.class).hasMessageContaining("EPOST_OMDIRIGERAS_TILL");
		assertThatThrownBy(() -> new MessagingProperties(3, 7, true, null, "+46702222222")).isInstanceOf(IllegalArgumentException.class);
	}

	private static EmailRequest email(final String recipient) {
		return new EmailRequest().emailAddress(recipient).subject("Beslut");
	}

	/** Sends through a client built with the real configuration and returns the recipient in the request that left it. */
	private static String send(final MessagingProperties properties, final Object request) {
		final var registration = ClientRegistration.withRegistrationId("messaging")
			.tokenUri("http://token.test")
			.clientId("klient")
			.clientSecret("hemlighet")
			.authorizationGrantType(AuthorizationGrantType.CLIENT_CREDENTIALS)
			.build();
		final var body = new String[1];
		final var builder = Feign.builder();
		new MessagingConfiguration().feignBuilderCustomizer(properties, new InMemoryClientRegistrationRepository(registration)).customize(builder);
		builder.requestInterceptors(List.of())
			.encoder((object, type, template) -> template.body(object instanceof final SmsRequest sms ? sms.getMobileNumber() : ((EmailRequest) object).getEmailAddress()))
			.client((sent, options) -> {
				body[0] = new String(sent.body(), StandardCharsets.UTF_8);
				return Response.builder().request(sent).status(200).headers(Map.of()).body("svar", StandardCharsets.UTF_8).build();
			})
			.target(TestApi.class, "http://api.test")
			.send(request);
		return body[0];
	}
}
