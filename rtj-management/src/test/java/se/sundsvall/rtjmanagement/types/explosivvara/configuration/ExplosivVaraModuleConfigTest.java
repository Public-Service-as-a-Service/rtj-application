package se.sundsvall.rtjmanagement.types.explosivvara.configuration;

import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import se.sundsvall.rtjmanagement.stakeholders.api.model.RoleDefinition;

import static java.util.stream.Collectors.toSet;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

class ExplosivVaraModuleConfigTest {

	private static final Map<String, Set<String>> EXPECTED_TRANSITIONS = Map.of(
		"REGISTERED", Set.of("AWAITING_POLICE_STATEMENT", "AWAITING_SUPPLEMENTATION", "INSPECTION_SCHEDULED", "DECIDED", "REJECTED"),
		"AWAITING_POLICE_STATEMENT", Set.of("REGISTERED", "AWAITING_SUPPLEMENTATION", "INSPECTION_SCHEDULED", "DECIDED", "REJECTED"),
		"AWAITING_SUPPLEMENTATION", Set.of("REGISTERED", "AWAITING_POLICE_STATEMENT", "INSPECTION_SCHEDULED", "DECIDED", "REJECTED"),
		"INSPECTION_SCHEDULED", Set.of("REGISTERED", "AWAITING_POLICE_STATEMENT", "AWAITING_SUPPLEMENTATION", "DECIDED", "REJECTED"),
		"DECIDED", Set.of("REVOKED"),
		"REJECTED", Set.of(),
		"REVOKED", Set.of());

	private final ExplosivVaraModuleConfig config = new ExplosivVaraModuleConfig();

	@Test
	void typeAndStatuses() {
		final var type = config.explosivVaraType();

		assertThat(type.typeSlug()).isEqualTo("EXPLOSIV_VARA");
		assertThat(type.displayName()).isEqualTo("Ansökan om tillstånd för explosiv vara");
		assertThat(type.allowedStatuses()).isEqualTo(EXPECTED_TRANSITIONS.keySet());
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"REGISTERED", "AWAITING_POLICE_STATEMENT", "AWAITING_SUPPLEMENTATION", "INSPECTION_SCHEDULED", "DECIDED", "REJECTED", "REVOKED"
	})
	void allowsExactlyTheExpectedTransitions(final String from) {
		final var type = config.explosivVaraType();

		final var reachable = type.allowedStatuses().stream().filter(to -> type.isValidTransition(from, to)).collect(toSet());

		assertThat(reachable).isEqualTo(EXPECTED_TRANSITIONS.get(from));
	}

	@Test
	void roles() {
		final var contribution = config.explosivVaraRoles();

		assertThat(contribution.typeSlug()).isEqualTo("EXPLOSIV_VARA");
		assertThat(contribution.roles()).extracting(RoleDefinition::code, RoleDefinition::maxOccurrences, RoleDefinition::required)
			.containsExactlyInAnyOrder(
				tuple("APPLICANT", 1, true),
				tuple("CONTACT_PERSON", 1, false),
				tuple("INVOICEE", 1, false),
				tuple("RESPONSIBLE_PERSON", 0, true),
				tuple("PARTICIPANT", 0, false),
				tuple("SIGNIFICANT_INFLUENCE", 0, false),
				tuple("INSPECTION_OFFICER", 1, false));
	}
}
