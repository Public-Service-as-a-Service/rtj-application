package se.sundsvall.rtjmanagement.types.egensotning.details.integration.messaging.configuration;

import feign.Feign;
import feign.RequestLine;
import feign.Response;
import generated.se.sundsvall.messaging.EmailRequest;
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

		assertThat(send(new MessagingProperties(3, 7, false, OWN), email)).isEqualTo(OWN);
		assertThat(email.getSubject()).isEqualTo("[Till registrator@example.org] Beslut");
	}

	@Test
	void emailToTheOwnAddressIsLeftAsItIs() {
		final var email = email(OWN);

		assertThat(send(new MessagingProperties(3, 7, false, OWN), email)).isEqualTo(OWN);
		assertThat(email.getSubject()).isEqualTo("Beslut");
	}

	@Test
	void emailReachesItsRecipientInProduction() {
		final var email = email(REAL);

		assertThat(send(new MessagingProperties(3, 7, true, null), email)).isEqualTo(REAL);
		assertThat(email.getSubject()).isEqualTo("Beslut");
	}

	@Test
	void settingsMustSayWhoReceivesMessages() {
		assertThatThrownBy(() -> new MessagingProperties(3, 7, false, " ")).isInstanceOf(IllegalArgumentException.class).hasMessageContaining("EPOST_OMDIRIGERAS_TILL");
		assertThatThrownBy(() -> new MessagingProperties(3, 7, true, OWN)).isInstanceOf(IllegalArgumentException.class).hasMessageContaining("EPOST_OMDIRIGERAS_TILL");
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
			.encoder((object, type, template) -> template.body(((EmailRequest) object).getEmailAddress()))
			.client((sent, options) -> {
				body[0] = new String(sent.body(), StandardCharsets.UTF_8);
				return Response.builder().request(sent).status(200).headers(Map.of()).body("svar", StandardCharsets.UTF_8).build();
			})
			.target(TestApi.class, "http://api.test")
			.send(request);
		return body[0];
	}
}
