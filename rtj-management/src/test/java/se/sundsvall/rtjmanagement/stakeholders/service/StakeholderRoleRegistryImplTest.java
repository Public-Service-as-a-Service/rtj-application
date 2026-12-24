package se.sundsvall.rtjmanagement.stakeholders.service;

import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import se.sundsvall.rtjmanagement.stakeholders.api.model.RoleDefinition;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class StakeholderRoleRegistryImplTest {

	private static final RoleDefinition ROLE = new RoleDefinition("APPLICANT", "Sökande", 1, true);

	private final StakeholderRoleRegistryImpl registry = new StakeholderRoleRegistryImpl(List.of(new StakeholderRoleContribution("SOTNING", Set.of(ROLE))));

	@Test
	void lookup() {
		assertThat(registry.knownTypes()).containsExactly("SOTNING");
		assertThat(registry.rolesFor("SOTNING")).containsExactly(ROLE);
		assertThat(registry.rolesFor("OKAND")).isEmpty();
		assertThat(registry.isValidRole("SOTNING", "APPLICANT")).isTrue();
		assertThat(registry.isValidRole("SOTNING", "OKAND")).isFalse();
		assertThat(registry.isValidRole("OKAND", "APPLICANT")).isFalse();
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = " ")
	void rejectsBlankCodes(final String value) {
		final var roles = Set.of(ROLE);

		assertThatThrownBy(() -> new StakeholderRoleContribution(value, roles)).isInstanceOf(IllegalArgumentException.class).hasMessage("typeSlug must not be blank");
		assertThatThrownBy(() -> new RoleDefinition(value, "Sökande", 1, true)).isInstanceOf(IllegalArgumentException.class).hasMessage("code must not be blank");
	}
}
