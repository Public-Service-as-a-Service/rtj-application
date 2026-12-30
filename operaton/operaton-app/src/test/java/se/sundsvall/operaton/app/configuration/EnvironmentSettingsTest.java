package se.sundsvall.operaton.app.configuration;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.ComponentScan;
import se.sundsvall.operaton.workers.rtjmanagement.configuration.RtjManagementProperties;
import se.sundsvall.operaton.workers.simulated.SimulationProperties;

import static org.assertj.core.api.Assertions.assertThat;

/** Loads the settings of each environment the way the service does when it starts. */
class EnvironmentSettingsTest {

	private static ApplicationContextRunner environment(final String profile, final String... variables) {
		return new ApplicationContextRunner()
			.withInitializer(new ConfigDataApplicationContextInitializer())
			.withPropertyValues("spring.profiles.active=" + profile)
			.withPropertyValues(variables);
	}

	@Test
	void onlyDevelopmentDeploysAtStartup() {
		environment("utveckling").run(context -> assertThat(context.getEnvironment().getProperty("operaton.deploy-at-startup")).isEqualTo("bpmn/egensotning.bpmn,bpmn/brandfarlig-vara.bpmn,bpmn/explosiv-vara.bpmn"));
		environment("test").run(context -> assertThat(context.getEnvironment().getProperty("operaton.deploy-at-startup")).isEmpty());
		environment("produktion").run(context -> assertThat(context.getEnvironment().getProperty("operaton.deploy-at-startup")).isEmpty());
	}

	/** An environment with real errands must never get a made-up answer from the police or NATEV. */
	@Test
	void onlyDevelopmentSimulatesOtherSystems() {
		assertThat(getSimulatedSystems("utveckling")).containsExactly("polisen", "miljokontoret", "remissinstans", "natev", "daedalos");
		assertThat(getSimulatedSystems("test")).isEmpty();
		assertThat(getSimulatedSystems("produktion")).isEmpty();
	}

	private static List<String> getSimulatedSystems(final String profile, final String... variables) {
		final var systems = new ArrayList<String>();
		environment(profile, variables).withUserConfiguration(SimulationSettings.class)
			.run(context -> systems.addAll(context.getBean(SimulationProperties.class).systems()));
		return systems;
	}

	@EnableConfigurationProperties(SimulationProperties.class)
	static class SimulationSettings {
	}

	@ParameterizedTest
	@CsvSource({
		"utveckling, NYCKEL_ARENDETJANST", "utveckling, NYCKEL_PROCESSMOTOR",
		"test, NYCKEL_ARENDETJANST", "test, NYCKEL_PROCESSMOTOR",
		"produktion, NYCKEL_ARENDETJANST", "produktion, NYCKEL_PROCESSMOTOR"
	})
	void nothingStartsWithoutTheServiceKeys(final String profile, final String missing) {
		final var variables = new ArrayList<>(List.of("RTJ_MANAGEMENT_URL=http://rtj-test-rtj:8080", "NYCKEL_ARENDETJANST=" + "a".repeat(32), "NYCKEL_PROCESSMOTOR=" + "p".repeat(32)));
		services(profile, variables).run(context -> {
			assertThat(context).hasNotFailed();
			assertThat(context.getBean(RtjManagementProperties.class).apiKey()).isEqualTo("p".repeat(32));
		});

		variables.removeIf(variable -> variable.startsWith(missing + "="));
		services(profile, variables).run(context -> assertThat(context).getFailure().rootCause().hasMessageContaining(missing));
	}

	private static ApplicationContextRunner services(final String profile, final List<String> variables) {
		return new ApplicationContextRunner()
			.withInitializer(new ConfigDataApplicationContextInitializer())
			.withUserConfiguration(ServiceSettings.class)
			.withPropertyValues("spring.profiles.active=" + profile)
			.withPropertyValues(variables.toArray(String[]::new));
	}

	@EnableConfigurationProperties(RtjManagementProperties.class)
	@ComponentScan("se.sundsvall.operaton.core.callers")
	static class ServiceSettings {
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"utveckling", "test"
	})
	void waitsUntilTheDocumentValidationHasGivenUpOnEneo(final String profile) {
		// Upload, question and removal for each of two documents, 30 seconds each at most.
		environment(profile).run(context -> assertThat(context.getEnvironment().getProperty("integration.rtj-management.read-timeout", Integer.class)).isGreaterThan(2 * 3 * 30));
	}
}
