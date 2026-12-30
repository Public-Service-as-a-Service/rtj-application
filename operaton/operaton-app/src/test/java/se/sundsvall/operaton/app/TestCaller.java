package se.sundsvall.operaton.app;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.resttestclient.TestRestTemplate;
import org.springframework.boot.webtestclient.autoconfigure.WebTestClientBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.event.ContextRefreshedEvent;
import org.springframework.context.event.EventListener;

import static org.springframework.http.HttpHeaders.AUTHORIZATION;

/** Lets the tests call the service as rtj-management does. Found by the component scan of {@link Application}. */
@Configuration
class TestCaller {

	private final String authorization;
	private final ObjectProvider<TestRestTemplate> restTemplate;

	TestCaller(@Value("${operaton.callers.arendetjanst}") final String key, final ObjectProvider<TestRestTemplate> restTemplate) {
		this.authorization = "Bearer " + key;
		this.restTemplate = restTemplate;
	}

	@Bean
	WebTestClientBuilderCustomizer webTestClientKey() {
		return builder -> builder.defaultHeader(AUTHORIZATION, authorization);
	}

	@EventListener(ContextRefreshedEvent.class)
	void addKeyToRestTemplate() {
		restTemplate.ifAvailable(template -> template.getRestTemplate().getInterceptors().add((request, body, execution) -> {
			request.getHeaders().set(AUTHORIZATION, authorization);
			return execution.execute(request, body);
		}));
	}
}
