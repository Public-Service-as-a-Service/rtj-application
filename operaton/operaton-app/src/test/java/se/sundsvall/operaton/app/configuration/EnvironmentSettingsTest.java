package se.sundsvall.operaton.app.configuration;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import se.sundsvall.operaton.workers.messaging.configuration.MessagingProperties;

import static org.assertj.core.api.Assertions.assertThat;

/** Loads the settings of each environment the way the service does when it starts. */
class EnvironmentSettingsTest {

	private static final String OWN = "utvecklare@example.com";

	@EnableConfigurationProperties(MessagingProperties.class)
	static class Settings {
	}

	private static ApplicationContextRunner environment(final String profile, final String... variables) {
		return new ApplicationContextRunner()
			.withInitializer(new ConfigDataApplicationContextInitializer())
			.withUserConfiguration(Settings.class)
			.withPropertyValues("spring.profiles.active=" + profile)
			.withPropertyValues(variables);
	}

	@Test
	void developmentSendsToTheDeveloperThroughTheMockGateway() {
		environment("utveckling").run(context -> assertThat(context).hasFailed());
		environment("utveckling", "EPOST_OMDIRIGERAS_TILL=" + OWN).run(context -> {
			final var messaging = context.getBean(MessagingProperties.class);
			assertThat(messaging.realRecipients()).isFalse();
			assertThat(messaging.redirectEmailTo()).isEqualTo(OWN);
			assertThat(context.getEnvironment().getProperty("integration.messaging.url")).contains("mockgw");
		});
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"utveckling", "test"
	})
	void nothingStartsWithoutAnAddressToRedirectTo(final String profile) {
		environment(profile, "EPOST_OMDIRIGERAS_TILL=").run(context -> assertThat(context).hasFailed());
	}

	@Test
	void nothingStartsWithoutAnEnvironment() {
		new ApplicationContextRunner()
			.withInitializer(new ConfigDataApplicationContextInitializer())
			.withUserConfiguration(Settings.class)
			.run(context -> assertThat(context).hasFailed());
	}

	@Test
	void testRedirects() {
		environment("test").run(context -> assertThat(context).hasFailed());
		environment("test", "EPOST_OMDIRIGERAS_TILL=" + OWN).run(context -> {
			assertThat(context.getBean(MessagingProperties.class).realRecipients()).isFalse();
			assertThat(context.getBean(MessagingProperties.class).redirectEmailTo()).isEqualTo(OWN);
		});
	}

	@Test
	void productionReachesTheRealRecipientsAndNeverRedirects() {
		environment("produktion").run(context -> assertThat(context.getBean(MessagingProperties.class).realRecipients()).isTrue());
		environment("produktion", "EPOST_OMDIRIGERAS_TILL=" + OWN).run(context -> assertThat(context).hasFailed());
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"test", "produktion"
	})
	void addressesComeFromTheEnvironment(final String profile) {
		environment(profile, "EPOST_OMDIRIGERAS_TILL=" + ("test".equals(profile) ? OWN : ""), "MESSAGING_URL=https://messaging.test", "TOKEN_URL=https://token.test").run(context -> {
			final var environment = context.getEnvironment();
			assertThat(environment.getProperty("integration.messaging.url")).isEqualTo("https://messaging.test");
			assertThat(environment.getProperty("spring.security.oauth2.client.provider.messaging.token-uri")).isEqualTo("https://token.test");
		});
	}

	@Test
	void onlyDevelopmentDeploysAtStartupAndOnlyEgensotning() {
		environment("utveckling", "EPOST_OMDIRIGERAS_TILL=" + OWN).run(context -> assertThat(context.getEnvironment().getProperty("operaton.deploy-at-startup")).isEqualTo("bpmn/egensotning.bpmn"));
		environment("test", "EPOST_OMDIRIGERAS_TILL=" + OWN).run(context -> assertThat(context.getEnvironment().getProperty("operaton.deploy-at-startup")).isEmpty());
		environment("produktion").run(context -> assertThat(context.getEnvironment().getProperty("operaton.deploy-at-startup")).isEmpty());
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"utveckling", "test"
	})
	void waitsUntilTheDocumentValidationHasGivenUpOnEneo(final String profile) {
		// Upload, question and removal for each of two documents, 30 seconds each at most.
		environment(profile, "EPOST_OMDIRIGERAS_TILL=" + OWN).run(context -> assertThat(context.getEnvironment().getProperty("integration.rtj-management.read-timeout", Integer.class)).isGreaterThan(2 * 3 * 30));
	}
}
