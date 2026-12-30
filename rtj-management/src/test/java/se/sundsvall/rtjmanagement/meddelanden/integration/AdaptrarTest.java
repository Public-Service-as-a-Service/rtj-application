package se.sundsvall.rtjmanagement.meddelanden.integration;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.FilterType;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import se.sundsvall.rtjmanagement.meddelanden.service.Epost;
import se.sundsvall.rtjmanagement.meddelanden.service.MeddelandeService;

import static org.assertj.core.api.Assertions.assertThat;

/** Startar modulen med inställningarna för varje miljö, på samma sätt som tjänsten. */
class AdaptrarTest {

	@Configuration
	@ComponentScan(basePackages = {
		"se.sundsvall.rtjmanagement.meddelanden", "se.sundsvall.rtjmanagement.forbund"
	}, excludeFilters = @ComponentScan.Filter(type = FilterType.REGEX, pattern = ".*Test.*"))
	@ConfigurationPropertiesScan("se.sundsvall.rtjmanagement.meddelanden")
	static class Module {
	}

	@ParameterizedTest
	@MethodSource("files")
	void everyForbundHasAnAdapterForRealMessages(final String forbund) {
		start("test", forbund, "MESSAGING_URL=https://messaging.test", "SMTP_HOST=smtp.test").run(context -> assertThat(context).hasSingleBean(MeddelandeService.class));
	}

	static Stream<String> files() throws IOException {
		return Stream.of(new PathMatchingResourcePatternResolver().getResources("classpath:forbund/*.yml")).map(file -> file.getFilename().replaceFirst("\\.yml$", ""));
	}

	@Test
	void theChosenAdapterMustHaveItsSettings() {
		assertStops(start("test", "medelpad", "SMTP_HOST=smtp.test"), "med messaging: MESSAGING_URL saknas");
		assertStops(start("test", "provforbundet", "MESSAGING_URL=https://messaging.test"), "med smtp: SMTP_HOST saknas");
		assertStops(start("test", "provforbundet", "SMTP_HOST=smtp.test", "SMTP_USER=rtj"), "SMTP_USER och SMTP_PASSWORD måste anges tillsammans");
		assertStops(start("test", "provforbundet", "SMTP_HOST=smtp.test", "SMTP_KRYPTERING=ingen"), "bara användas i utveckling");
		assertStops(start("test", "provforbundet", "SMTP_HOST=smtp.test", "SMTP_KRYPTERING="), "SMTP_KRYPTERING saknas");
	}

	@Test
	void developmentCanSimulateAndSendUnencrypted() {
		start("utveckling", "medelpad", "MEDDELANDEADAPTER=simulerad").run(context -> assertThat(context.getBean(MeddelandeService.class)
			.skickaEpost("2281", new Epost("anna@example.org", "Ämne", "Text"))).get().asString().startsWith("SIMULERAD-"));
		start("utveckling", "medelpad", "MEDDELANDEADAPTER=smtp", "SMTP_HOST=localhost", "SMTP_KRYPTERING=ingen").run(context -> assertThat(context).hasNotFailed());
	}

	@Test
	void nothingIsSimulatedOutsideDevelopment() {
		final var simulerad = new ArrayList<String>();
		start("test", "medelpad", "MESSAGING_URL=https://messaging.test").run(context -> context.getBeansOfType(Meddelandeadapter.class).values().stream()
			.filter(adapter -> adapter.namn().equals("simulerad")).forEach(adapter -> simulerad.addAll(adapter.fel())));

		assertThat(simulerad).containsExactly("får bara användas i utveckling");
	}

	private static void assertStops(final ApplicationContextRunner runner, final String message) {
		runner.run(context -> assertThat(context).getFailure().rootCause().hasMessageContaining(message));
	}

	private static ApplicationContextRunner start(final String profile, final String forbund, final String... variables) {
		final var all = new ArrayList<>(List.of("spring.profiles.active=" + profile, "forbund=" + forbund, "EPOST_OMDIRIGERAS_TILL=utvecklare@example.com"));
		all.addAll(List.of(variables));
		return new ApplicationContextRunner()
			.withInitializer(new ConfigDataApplicationContextInitializer())
			.withUserConfiguration(Module.class)
			.withPropertyValues(all.toArray(String[]::new));
	}
}
