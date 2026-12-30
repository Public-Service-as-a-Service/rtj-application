package se.sundsvall.rtjmanagement.types.egensotning.details.integration.eneo;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import static org.assertj.core.api.Assertions.assertThat;

/** Läser inställningarna för utveckling så som tjänsten gör när den startar. Granskningen ska gå till riktiga Eneo. */
class EneoEnvironmentTest {

	private static final UUID BRANDSKYDDSKONTROLL = UUID.randomUUID();
	private static final UUID EGENSOTNING = UUID.randomUUID();
	private static final String[] VARIABLES = {
		"ENEO_URL=https://eneo.test", "ENEO_API_KEY=nyckel",
		"ENEO_ASSISTANT_BRANDSKYDDSKONTROLL=" + BRANDSKYDDSKONTROLL, "ENEO_ASSISTANT_EGENSOTNING=" + EGENSOTNING,
		"ENEO_TOKEN_URL=https://token.test", "ENEO_CLIENT_ID=klient", "ENEO_CLIENT_SECRET=hemlighet"
	};

	@EnableConfigurationProperties(EneoProperties.class)
	static class Settings {
	}

	private static ApplicationContextRunner development(final String... variables) {
		return new ApplicationContextRunner()
			.withInitializer(new ConfigDataApplicationContextInitializer())
			.withUserConfiguration(Settings.class)
			.withPropertyValues("spring.profiles.active=utveckling")
			.withPropertyValues(variables);
	}

	@Test
	void everySettingComesFromTheEnvironment() {
		development(VARIABLES).run(context -> assertThat(context.getBean(EneoProperties.class)).isEqualTo(new EneoProperties(
			"https://eneo.test", "nyckel",
			new EneoProperties.Oauth2("https://token.test", "klient", "hemlighet", "client_credentials"),
			new EneoProperties.Assistants(BRANDSKYDDSKONTROLL, EGENSOTNING),
			null, 5, 30)));
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"ENEO_URL", "ENEO_API_KEY", "ENEO_ASSISTANT_BRANDSKYDDSKONTROLL", "ENEO_ASSISTANT_EGENSOTNING", "ENEO_TOKEN_URL", "ENEO_CLIENT_ID", "ENEO_CLIENT_SECRET"
	})
	void nothingIsSimulatedWhenAVariableIsMissing(final String name) throws IOException {
		final var others = Arrays.stream(VARIABLES).filter(variable -> !variable.startsWith(name + "=")).toArray(String[]::new);

		development(others).run(context -> assertThat(context).hasFailed());
		// Dokploy ska stoppa driftsättningen och säga vilken variabel som saknas.
		assertThat(Files.readString(Path.of("../docker-compose.yml"))).contains("%1$s: ${%1$s:?Ange %1$s}".formatted(name));
	}
}
