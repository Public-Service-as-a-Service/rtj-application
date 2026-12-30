package se.sundsvall.rtjmanagement.operaton.integration.configuration;

import org.springframework.cloud.openfeign.FeignBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import se.sundsvall.dept44.configuration.feign.FeignConfiguration;
import se.sundsvall.dept44.configuration.feign.FeignMultiCustomizer;
import se.sundsvall.dept44.configuration.feign.decoder.ProblemErrorDecoder;

import static org.springframework.http.HttpHeaders.AUTHORIZATION;

@Import(FeignConfiguration.class)
public class OperatonConfiguration {

	public static final String CLIENT_ID = "operaton";

	@Bean
	FeignBuilderCustomizer feignBuilderCustomizer(final OperatonProperties operatonProperties) {
		return FeignMultiCustomizer.create()
			.withErrorDecoder(new ProblemErrorDecoder(CLIENT_ID))
			.withRequestTimeoutsInSeconds(operatonProperties.connectTimeout(), operatonProperties.readTimeout())
			.withRequestInterceptor(template -> template.header(AUTHORIZATION, "Bearer " + operatonProperties.apiKey()))
			.composeCustomizersToOne();
	}
}
