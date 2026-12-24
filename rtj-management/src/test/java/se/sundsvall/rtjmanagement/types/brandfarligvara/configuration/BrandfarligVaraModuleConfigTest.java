package se.sundsvall.rtjmanagement.types.brandfarligvara.configuration;

import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import se.sundsvall.rtjmanagement.stakeholders.api.model.RoleDefinition;

import static java.util.stream.Collectors.toSet;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

class BrandfarligVaraModuleConfigTest {

	private static final Map<String, Set<String>> EXPECTED_TRANSITIONS = Map.of(
		"REGISTERED", Set.of("AWAITING_CONSULTATION", "AWAITING_SUPPLEMENTATION", "INSPECTION_SCHEDULED", "DECIDED", "REJECTED"),
		"AWAITING_CONSULTATION", Set.of("REGISTERED", "AWAITING_SUPPLEMENTATION", "INSPECTION_SCHEDULED", "DECIDED", "REJECTED"),
		"AWAITING_SUPPLEMENTATION", Set.of("REGISTERED", "AWAITING_CONSULTATION", "INSPECTION_SCHEDULED", "DECIDED", "REJECTED"),
		"INSPECTION_SCHEDULED", Set.of("REGISTERED", "AWAITING_CONSULTATION", "AWAITING_SUPPLEMENTATION", "DECIDED", "REJECTED"),
		"DECIDED", Set.of("REVOKED"),
		"REJECTED", Set.of(),
		"REVOKED", Set.of());

	private final BrandfarligVaraModuleConfig config = new BrandfarligVaraModuleConfig();

	@Test
	void typeAndStatuses() {
		final var type = config.brandfarligVaraType();

		assertThat(type.typeSlug()).isEqualTo("BRANDFARLIG_VARA");
		assertThat(type.displayName()).isEqualTo("Ansökan om tillstånd för brandfarlig vara");
		assertThat(type.allowedStatuses()).isEqualTo(EXPECTED_TRANSITIONS.keySet());
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"REGISTERED", "AWAITING_CONSULTATION", "AWAITING_SUPPLEMENTATION", "INSPECTION_SCHEDULED", "DECIDED", "REJECTED", "REVOKED"
	})
	void allowsExactlyTheExpectedTransitions(final String from) {
		final var type = config.brandfarligVaraType();

		final var reachable = type.allowedStatuses().stream().filter(to -> type.isValidTransition(from, to)).collect(toSet());

		assertThat(reachable).isEqualTo(EXPECTED_TRANSITIONS.get(from));
	}

	@Test
	void roles() {
		final var contribution = config.brandfarligVaraRoles();

		assertThat(contribution.typeSlug()).isEqualTo("BRANDFARLIG_VARA");
		assertThat(contribution.roles()).extracting(RoleDefinition::code, RoleDefinition::maxOccurrences, RoleDefinition::required)
			.containsExactlyInAnyOrder(
				tuple("APPLICANT", 1, true),
				tuple("CONTACT_PERSON", 1, false),
				tuple("INVOICEE", 1, false),
				tuple("RESPONSIBLE_PERSON", 0, true),
				tuple("INSPECTION_OFFICER", 1, false));
	}
}
