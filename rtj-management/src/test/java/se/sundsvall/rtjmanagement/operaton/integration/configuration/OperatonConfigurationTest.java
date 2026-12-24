package se.sundsvall.rtjmanagement.operaton.integration.configuration;

import feign.Feign;
import feign.Request;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import se.sundsvall.dept44.configuration.feign.decoder.ProblemErrorDecoder;
import se.sundsvall.dept44.configuration.feign.interceptor.OAuth2RequestInterceptor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class OperatonConfigurationTest {

	@Test
	void configuresTimeoutsErrorHandlingAndAuthentication() {
		final var registrations = mock(ClientRegistrationRepository.class);
		when(registrations.findByRegistrationId("operaton")).thenReturn(ClientRegistration.withRegistrationId("operaton")
			.authorizationGrantType(AuthorizationGrantType.CLIENT_CREDENTIALS).clientId("id").clientSecret("secret").tokenUri("http://token.url").build());
		final var builder = mock(Feign.Builder.class);

		new OperatonConfiguration().feignBuilderCustomizer(new OperatonProperties(5, 30), registrations).customize(builder);

		final var options = ArgumentCaptor.forClass(Request.Options.class);
		verify(builder).options(options.capture());
		assertThat(options.getValue().connectTimeoutMillis()).isEqualTo(5000);
		assertThat(options.getValue().readTimeoutMillis()).isEqualTo(30000);
		verify(builder).errorDecoder(any(ProblemErrorDecoder.class));
		verify(builder).requestInterceptor(any(OAuth2RequestInterceptor.class));
	}
}
