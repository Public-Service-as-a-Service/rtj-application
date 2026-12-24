package se.sundsvall.rtjmanagement.core.service.registry;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ErrandTypeRegistryImplTest {

	private static final ErrandTypeContribution TYPE = ErrandTypeContribution.builder("SOTNING")
		.displayName("Egen sotning")
		.allowedStatuses("VILANDE")
		.allowedTransition("NY", "PAGAR", "KLAR")
		.allowedTransition("NY", "AVBRUTEN")
		.build();

	private final ErrandTypeRegistryImpl registry = new ErrandTypeRegistryImpl(List.of(TYPE));

	@Test
	void contribution() {
		assertThat(TYPE.typeSlug()).isEqualTo("SOTNING");
		assertThat(TYPE.displayName()).isEqualTo("Egen sotning");
		assertThat(TYPE.allowedStatuses()).containsExactlyInAnyOrder("VILANDE", "NY", "PAGAR", "KLAR", "AVBRUTEN");
	}

	@Test
	void lookup() {
		assertThat(registry.knownSlugs()).containsExactly("SOTNING");
		assertThat(registry.exists("SOTNING")).isTrue();
		assertThat(registry.exists("OKAND")).isFalse();
		assertThat(registry.get("SOTNING")).isSameAs(TYPE);
		assertThatThrownBy(() -> registry.get("OKAND")).isInstanceOf(IllegalArgumentException.class).hasMessage("Unknown errand type: OKAND");
	}

	@ParameterizedTest
	@CsvSource({
		"SOTNING, NY, true", "SOTNING, OKAND, false", "OKAND, NY, false"
	})
	void isValidStatus(final String slug, final String status, final boolean expected) {
		assertThat(registry.isValidStatus(slug, status)).isEqualTo(expected);
	}

	@ParameterizedTest
	@CsvSource({
		"SOTNING, NY, KLAR, true", "SOTNING, NY, AVBRUTEN, true", "SOTNING, KLAR, NY, false", "SOTNING, NY, VILANDE, false", "OKAND, NY, KLAR, false"
	})
	void isValidTransition(final String slug, final String from, final String to, final boolean expected) {
		assertThat(registry.isValidTransition(slug, from, to)).isEqualTo(expected);
	}
}
