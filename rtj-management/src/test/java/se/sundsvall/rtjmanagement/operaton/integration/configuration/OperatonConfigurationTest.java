package se.sundsvall.rtjmanagement.operaton.integration.configuration;

import feign.Feign;
import feign.Request;
import feign.RequestInterceptor;
import feign.RequestTemplate;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import se.sundsvall.dept44.configuration.feign.decoder.ProblemErrorDecoder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class OperatonConfigurationTest {

	private static final String URL = "http://operaton:8080";
	private static final String KEY = "nyckel-".repeat(5);

	@Test
	void configuresTimeoutsErrorHandlingAndTheServiceKey() {
		final var builder = mock(Feign.Builder.class);

		new OperatonConfiguration().feignBuilderCustomizer(new OperatonProperties(URL, KEY, 5, 30)).customize(builder);

		final var options = ArgumentCaptor.forClass(Request.Options.class);
		verify(builder).options(options.capture());
		assertThat(options.getValue().connectTimeoutMillis()).isEqualTo(5000);
		assertThat(options.getValue().readTimeoutMillis()).isEqualTo(30000);
		verify(builder).errorDecoder(any(ProblemErrorDecoder.class));

		final var interceptors = ArgumentCaptor.forClass(RequestInterceptor.class);
		verify(builder, atLeastOnce()).requestInterceptor(interceptors.capture());
		final var template = new RequestTemplate();
		interceptors.getAllValues().forEach(interceptor -> interceptor.apply(template));
		assertThat(template.headers().get("Authorization")).containsExactly("Bearer " + KEY);
	}

	@Test
	void refusesToStartWithoutAKeyOrWithAnUnencryptedAddress() {
		assertThatIllegalArgumentException().isThrownBy(() -> new OperatonProperties(URL, "", 5, 30)).withMessageContaining("NYCKEL_ARENDETJANST");
		assertThatIllegalArgumentException().isThrownBy(() -> new OperatonProperties("http://operaton.example.com", KEY, 5, 30)).withMessageContaining("OPERATON_URL");
	}
}
