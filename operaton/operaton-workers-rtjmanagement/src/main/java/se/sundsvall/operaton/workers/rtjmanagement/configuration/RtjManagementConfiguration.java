package se.sundsvall.operaton.workers.rtjmanagement.configuration;

import org.springframework.cloud.openfeign.FeignBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import se.sundsvall.dept44.configuration.feign.FeignConfiguration;
import se.sundsvall.dept44.configuration.feign.FeignMultiCustomizer;
import se.sundsvall.dept44.configuration.feign.decoder.ProblemErrorDecoder;

import static org.springframework.http.HttpHeaders.AUTHORIZATION;

@Import(FeignConfiguration.class)
public class RtjManagementConfiguration {

	public static final String CLIENT_ID = "rtj-management";

	@Bean
	FeignBuilderCustomizer feignBuilderCustomizer(final RtjManagementProperties rtjManagementProperties) {
		return FeignMultiCustomizer.create()
			.withErrorDecoder(new ProblemErrorDecoder(CLIENT_ID))
			.withRequestTimeoutsInSeconds(rtjManagementProperties.connectTimeout(), rtjManagementProperties.readTimeout())
			.withRequestInterceptor(template -> template.header(AUTHORIZATION, "Bearer " + rtjManagementProperties.apiKey()))
			.composeCustomizersToOne();
	}
}
