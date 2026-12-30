package se.sundsvall.rtjmanagement.anropare;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import se.sundsvall.rtjmanagement.operaton.integration.configuration.OperatonProperties;

import static org.assertj.core.api.Assertions.assertThat;

/** Läser inställningarna i varje miljö så som tjänsten gör när den startar. */
class AnroparPropertiesTest {

	private static final String[] VARIABLES = {
		"OPERATON_URL=http://rtj-test-operaton:8080",
		"NYCKEL_WEBB=" + "w".repeat(32), "NYCKEL_PROCESSMOTOR=" + "p".repeat(32), "NYCKEL_ARENDETJANST=" + "a".repeat(32)
	};

	@EnableConfigurationProperties({
		AnroparProperties.class, OperatonProperties.class
	})
	static class Settings {
	}

	private static ApplicationContextRunner environment(final String profile, final String... variables) {
		return new ApplicationContextRunner()
			.withInitializer(new ConfigDataApplicationContextInitializer())
			.withUserConfiguration(Settings.class)
			.withPropertyValues("spring.profiles.active=" + profile)
			.withPropertyValues(variables);
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"utveckling", "test", "produktion"
	})
	void theKeysComeFromTheEnvironment(final String profile) {
		environment(profile, VARIABLES).run(context -> {
			assertThat(context.getBean(AnroparProperties.class)).isEqualTo(new AnroparProperties("w".repeat(32), "p".repeat(32)));
			assertThat(context.getBean(OperatonProperties.class).apiKey()).isEqualTo("a".repeat(32));
		});
	}

	@ParameterizedTest
	@CsvSource({
		"utveckling, NYCKEL_WEBB", "utveckling, NYCKEL_PROCESSMOTOR", "utveckling, NYCKEL_ARENDETJANST",
		"test, NYCKEL_WEBB", "test, NYCKEL_PROCESSMOTOR", "test, NYCKEL_ARENDETJANST",
		"produktion, NYCKEL_WEBB", "produktion, NYCKEL_PROCESSMOTOR", "produktion, NYCKEL_ARENDETJANST"
	})
	void nothingStartsWithoutEveryKey(final String profile, final String name) throws IOException {
		final var others = Arrays.stream(VARIABLES).filter(variable -> !variable.startsWith(name + "=")).toArray(String[]::new);

		environment(profile, others).run(context -> assertThat(context).getFailure().rootCause().hasMessageContaining(name));
		// Dokploy ska stoppa driftsättningen och säga vilken variabel som saknas.
		final var file = "utveckling".equals(profile) ? "../docker-compose.yml" : "../docker-compose.drift.yml";
		assertThat(Files.readString(Path.of(file))).contains("%1$s: ${%1$s:?Ange %1$s".formatted(name));
	}

	@Test
	void theCallersMayNotShareAKey() {
		environment("test", VARIABLES).withPropertyValues("NYCKEL_WEBB=" + "p".repeat(32))
			.run(context -> assertThat(context).getFailure().rootCause().hasMessageContaining("Varje anropare ska ha en egen nyckel"));
	}
}
