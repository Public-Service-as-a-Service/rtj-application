package se.sundsvall.operaton.core.callers;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;

@Configuration
@EnableConfigurationProperties(CallerProperties.class)
class CallerConfiguration {

	/** Before every other filter and for every path, so that /engine-rest, Cockpit and /actuator are covered too. */
	@Bean
	FilterRegistrationBean<CallerKeyFilter> callerKeyFilter(final CallerProperties properties) {
		final var registration = new FilterRegistrationBean<>(new CallerKeyFilter(properties.keys()));
		registration.setOrder(Ordered.HIGHEST_PRECEDENCE);
		return registration;
	}
}
