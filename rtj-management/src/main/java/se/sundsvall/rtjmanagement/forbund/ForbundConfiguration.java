package se.sundsvall.rtjmanagement.forbund;

import java.io.IOException;
import java.time.format.DateTimeParseException;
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
import se.sundsvall.rtjmanagement.forbund.Forbund.Kommun;

/**
 * Läser förbundets fil. Tjänsten startar inte om förbundet inte är valt eller om en uppgift saknas, eftersom ett beslut
 * annars kan gå ut med fel avsändare eller fel länsstyrelse.
 */
@Configuration
class ForbundConfiguration {

	static final String PROVFORBUND = "provforbundet";

	private static final Pattern FILNAMN = Pattern.compile("[a-z0-9-]+");
	private static final Pattern EPOST = Pattern.compile("[^\\s@]+@[^\\s@]+");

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
		if (!FILNAMN.matcher(id).matches() || !file.exists()) {
			throw new IllegalStateException("FORBUND=%s har ingen fil i mappen forbund".formatted(id));
		}
		return read(id, file);
	}

	static Forbund read(final String id, final Resource file) throws IOException {
		final var sources = ConfigurationPropertySources.from(new YamlPropertySourceLoader().load(id, file));
		final var forbund = new Binder(sources).bindOrCreate("", Forbund.class);
		final var missing = missing(forbund);
		if (!missing.isEmpty()) {
			throw new IllegalStateException("Förbundets fil %s.yml är ofullständig. Saknas eller är fel: %s".formatted(id, String.join(", ", missing)));
		}
		return forbund;
	}

	private static List<String> missing(final Forbund forbund) {
		final var missing = new ArrayList<String>();
		require(missing, "namn", forbund.namn());
		require(missing, "formelltNamn", forbund.formelltNamn());
		if (!EPOST.matcher(Optional.ofNullable(forbund.avsandare()).orElse("")).matches()) {
			missing.add("avsandare");
		}
		require(missing, "meddelanden", forbund.meddelanden());
		final var kommuner = Optional.ofNullable(forbund.kommuner()).orElse(List.of());
		if (kommuner.isEmpty()) {
			missing.add("kommuner");
		}
		for (int i = 0; i < kommuner.size(); i++) {
			final Kommun kommun = kommuner.get(i);
			require(missing, "kommuner[%d].namn".formatted(i), kommun.namn());
			require(missing, "kommuner[%d].lansstyrelse".formatted(i), kommun.lansstyrelse());
		}
		requireGiltighet(missing, Optional.ofNullable(forbund.giltighet()).orElseGet(() -> new Giltighet(null, null, null, null)));
		return missing;
	}

	private static void requireGiltighet(final List<String> missing, final Giltighet giltighet) {
		requireYears(missing, "giltighet.egenSotning", giltighet.egenSotning(), 0, Integer.MAX_VALUE);
		requireYears(missing, "giltighet.brandfarligVara", giltighet.brandfarligVara(), 1, Integer.MAX_VALUE);
		requireYears(missing, "giltighet.explosivVara", giltighet.explosivVara(), 1, Giltighet.MAX_EXPLOSIV_VARA);
		if (giltighet.slutdatum() == null || !giltighet.slutdatum().stream().allMatch(ForbundConfiguration::isDate)) {
			missing.add("giltighet.slutdatum");
		}
	}

	private static void requireYears(final List<String> missing, final String field, final Integer value, final int min, final int max) {
		if (value == null || value < min || value > max) {
			missing.add(field);
		}
	}

	private static boolean isDate(final String value) {
		try {
			return Giltighet.toMonthDay(value) != null;
		} catch (final DateTimeParseException e) {
			return false;
		}
	}

	private static void require(final List<String> missing, final String field, final String value) {
		if (!StringUtils.hasText(value)) {
			missing.add(field);
		}
	}
}
