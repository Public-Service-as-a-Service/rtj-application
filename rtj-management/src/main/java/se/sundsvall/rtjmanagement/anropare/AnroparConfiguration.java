package se.sundsvall.rtjmanagement.anropare;

import java.util.List;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;

@Configuration
@EnableConfigurationProperties(AnroparProperties.class)
class AnroparConfiguration {

	/** Först av alla filter och för alla adresser, så att inget svarar utan nyckel, inte heller /actuator och /api-docs. */
	@Bean
	FilterRegistrationBean<AnroparFilter> anroparFilter(final AnroparProperties properties) {
		final var registration = new FilterRegistrationBean<>(new AnroparFilter(List.of(properties.webb(), properties.processmotor())));
		registration.setOrder(Ordered.HIGHEST_PRECEDENCE);
		return registration;
	}
}
