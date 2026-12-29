package se.sundsvall.operaton.core.forbund;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.ConfigurationPropertySources;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.util.StringUtils;
import se.sundsvall.operaton.core.forbund.Forbund.Kommun;

/**
 * Reads the rescue service's settings from {@code forbund/<name>.yml}, the same file as rtj-management and the web. The
 * service refuses to start without them, since a decision could otherwise go out in the wrong name.
 */
@Configuration
class ForbundConfiguration {

	static final String PROVFORBUND = "provforbundet";

	private static final Pattern FILE_NAME = Pattern.compile("[a-z0-9-]+");
	private static final Pattern EMAIL = Pattern.compile("[^\\s@]+@[^\\s@]+");

	@Bean
	Forbund forbund(@Value("${forbund:}") final String id, final Environment environment) throws IOException {
		if (PROVFORBUND.equals(id) && environment.acceptsProfiles(Profiles.of("produktion"))) {
			throw new IllegalStateException("FORBUND=%s är ett påhittat förbund för tester och får inte användas i produktion".formatted(PROVFORBUND));
		}
		return read(id);
	}

	static Forbund read(final String id) throws IOException {
		if (!StringUtils.hasText(id)) {
			throw new IllegalStateException("FORBUND saknas. Ange namnet på förbundets fil i mappen forbund, till exempel medelpad");
		}
		final var file = new ClassPathResource("forbund/%s.yml".formatted(id));
		if (!FILE_NAME.matcher(id).matches() || !file.exists()) {
			throw new IllegalStateException("FORBUND=%s har ingen fil i mappen forbund".formatted(id));
		}
		return read(id, file);
	}

	static Forbund read(final String id, final Resource file) throws IOException {
		final var sources = ConfigurationPropertySources.from(new YamlPropertySourceLoader().load(id, file));
		final var forbund = new Binder(sources).bindOrCreate("", Forbund.class);
		final var missing = findMissing(forbund);
		if (!missing.isEmpty()) {
			throw new IllegalStateException("Förbundets fil %s.yml är ofullständig. Saknas eller är fel: %s".formatted(id, String.join(", ", missing)));
		}
		return forbund;
	}

	private static List<String> findMissing(final Forbund forbund) {
		final var missing = new ArrayList<String>();
		require(missing, "namn", forbund.namn());
		require(missing, "formelltNamn", forbund.formelltNamn());
		if (!isEmail(forbund.avsandare())) {
			missing.add("avsandare");
		}
		if (!isEmail(forbund.polisensEpost())) {
			missing.add("polisensEpost");
		}
		final var kommuner = Optional.ofNullable(forbund.kommuner()).orElse(List.of());
		if (kommuner.isEmpty()) {
			missing.add("kommuner");
		}
		for (int i = 0; i < kommuner.size(); i++) {
			final Kommun kommun = kommuner.get(i);
			require(missing, "kommuner[%d].namn".formatted(i), kommun.namn());
			require(missing, "kommuner[%d].lansstyrelse".formatted(i), kommun.lansstyrelse());
		}
		return missing;
	}

	private static boolean isEmail(final String value) {
		return value != null && EMAIL.matcher(value).matches();
	}

	private static void require(final List<String> missing, final String field, final String value) {
		if (!StringUtils.hasText(value)) {
			missing.add(field);
		}
	}
}
