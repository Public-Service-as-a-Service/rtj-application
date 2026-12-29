package se.sundsvall.operaton.core.forbund;

import java.io.IOException;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import se.sundsvall.operaton.core.forbund.Forbund.Kommun;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalStateException;

class ForbundConfigurationTest {

	private final ApplicationContextRunner runner = new ApplicationContextRunner().withUserConfiguration(ForbundConfiguration.class);

	@Test
	void readsMedelpad() {
		final var lansstyrelse = "Länsstyrelsen i Västernorrlands län";

		runner.withSystemProperties("FORBUND=medelpad").run(context -> assertThat(context.getBean(Forbund.class)).isEqualTo(new Forbund(
			"Räddningstjänsten Medelpad", "Medelpads Räddningstjänstförbund", "noreply@sundsvall.se", "registrator.nord@polisen.se",
			List.of(new Kommun("Sundsvall", lansstyrelse), new Kommun("Timrå", lansstyrelse), new Kommun("Ånge", lansstyrelse)))));
	}

	@Test
	void serviceDoesNotStartWithoutForbund() {
		runner.run(context -> assertThat(context).getFailure().rootCause().hasMessageContaining("FORBUND saknas"));
		runner.withPropertyValues("forbund=").run(context -> assertThat(context).getFailure().rootCause().hasMessageContaining("FORBUND saknas"));
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"okant", "Medelpad", "../forbund/medelpad"
	})
	void serviceDoesNotStartWithUnknownForbund(final String forbund) {
		runner.withPropertyValues("forbund=" + forbund).run(context -> assertThat(context).getFailure().rootCause().hasMessage("FORBUND=%s har ingen fil i mappen forbund", forbund));
	}

	@Test
	void madeUpForbundIsRefusedInProduction() {
		final var provforbund = runner.withPropertyValues("forbund=provforbundet");

		provforbund.withPropertyValues("spring.profiles.active=test").run(context -> assertThat(context).hasSingleBean(Forbund.class));
		provforbund.withPropertyValues("spring.profiles.active=produktion").run(context -> assertThat(context).getFailure().rootCause().hasMessageContaining("påhittat förbund"));
		runner.withPropertyValues("forbund=medelpad", "spring.profiles.active=produktion").run(context -> assertThat(context).hasSingleBean(Forbund.class));
	}

	/** Tries every file, so that a new rescue service gets its answer from the tests. */
	@ParameterizedTest
	@MethodSource("files")
	void everyFileIsComplete(final String forbund) throws IOException {
		assertThat(ForbundConfiguration.read(forbund)).isNotNull();
	}

	static Stream<String> files() throws IOException {
		return Stream.of(new PathMatchingResourcePatternResolver().getResources("classpath:forbund/*.yml")).map(file -> file.getFilename().replaceFirst("\\.yml$", ""));
	}

	@Test
	void everythingThatIsMissingIsNamed() {
		assertThatIllegalStateException().isThrownBy(() -> read("webbplats: https://example.com"))
			.withMessage("Förbundets fil prov.yml är ofullständig. Saknas eller är fel: namn, formelltNamn, avsandare, polisensEpost, kommuner");
		assertThatIllegalStateException().isThrownBy(() -> read("""
			namn: ' '
			formelltNamn: Förbundet
			avsandare: inte en adress
			polisensEpost: registrator@
			kommuner:
			  - namn: Provstad
			  - lansstyrelse: Länsstyrelsen
			"""))
			.withMessageEndingWith("fel: namn, avsandare, polisensEpost, kommuner[0].lansstyrelse, kommuner[1].namn");
	}

	private static Forbund read(final String yaml) throws IOException {
		return ForbundConfiguration.read("prov", new ByteArrayResource(yaml.getBytes(UTF_8)));
	}
}
