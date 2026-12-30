package se.sundsvall.rtjmanagement.meddelanden.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import static org.assertj.core.api.Assertions.assertThat;

/** Loads the settings of each environment the way the service does when it starts. */
class EnvironmentSettingsTest {

	private static final String OWN = "utvecklare@example.com";

	@EnableConfigurationProperties(MeddelandeProperties.class)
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
			final var meddelanden = context.getBean(MeddelandeProperties.class);
			assertThat(meddelanden.riktigaMottagare()).isFalse();
			assertThat(meddelanden.omdirigeraTill()).isEqualTo(OWN);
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
			assertThat(context.getBean(MeddelandeProperties.class).riktigaMottagare()).isFalse();
			assertThat(context.getBean(MeddelandeProperties.class).omdirigeraTill()).isEqualTo(OWN);
		});
	}

	@Test
	void productionReachesTheRealRecipientsAndNeverRedirects() {
		environment("produktion").run(context -> assertThat(context.getBean(MeddelandeProperties.class).riktigaMottagare()).isTrue());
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

	@ParameterizedTest
	@ValueSource(strings = {
		"utveckling", "test", "produktion"
	})
	void noEnvironmentEmptiesTheDatabaseAtNight(final String profile) {
		environment(profile, "EPOST_OMDIRIGERAS_TILL=" + ("produktion".equals(profile) ? "" : OWN))
			.run(context -> assertThat(context.getEnvironment().getProperty("scheduler.database-cleanup.cron")).isEqualTo("-"));
	}

	/** Bara utveckling får simulera utskick eller skicka dem okrypterat. */
	@Test
	void onlyDevelopmentChoosesAnotherAdapter() {
		environment("utveckling", "EPOST_OMDIRIGERAS_TILL=" + OWN, "MEDDELANDEADAPTER=simulerad").run(context -> {
			assertThat(context.getBean(MeddelandeProperties.class).utveckling()).isTrue();
			assertThat(context.getBean(MeddelandeProperties.class).adapter()).isEqualTo("simulerad");
		});
		environment("test", "EPOST_OMDIRIGERAS_TILL=" + OWN, "MEDDELANDEADAPTER=simulerad").run(context -> {
			assertThat(context.getBean(MeddelandeProperties.class).utveckling()).isFalse();
			assertThat(context.getBean(MeddelandeProperties.class).adapter()).isNull();
		});
		environment("produktion", "MEDDELANDEADAPTER=simulerad").run(context -> assertThat(context.getBean(MeddelandeProperties.class).utveckling()).isFalse());
		environment("test", "EPOST_OMDIRIGERAS_TILL=" + OWN, "meddelanden.adapter=smtp").run(context -> assertThat(context).hasFailed());
	}
}
