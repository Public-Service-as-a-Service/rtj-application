package se.sundsvall.rtjmanagement.types.egensotning.configuration;

import generated.se.sundsvall.messaging.EmailSender;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import se.sundsvall.rtjmanagement.stakeholders.api.model.RoleDefinition;

import static org.assertj.core.api.Assertions.assertThat;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.MEDELPAD;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.PROVFORBUND;

class EgensotningModuleConfigTest {

	private static final Set<String> STATUSES = Set.of("REGISTERED", "AWAITING_SUPPLEMENTATION", "UNDER_MANUAL_REVIEW", "ONGOING", "DECIDED", "REJECTED", "REVOKED");

	private final EgensotningModuleConfig config = new EgensotningModuleConfig();

	@Test
	void errandTypeIsRegisteredWithAllStatuses() {
		final var type = config.egensotningType();

		assertThat(type.typeSlug()).isEqualTo("EGENSOTNING");
		assertThat(type.displayName()).isEqualTo("Ansökan om egen sotning");
		assertThat(type.allowedStatuses()).isEqualTo(STATUSES);
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"REGISTERED", "AWAITING_SUPPLEMENTATION", "UNDER_MANUAL_REVIEW", "ONGOING"
	})
	void openErrandCanBeDecidedOrRejectedButNotRevoked(final String status) {
		final var type = config.egensotningType();

		assertThat(type.isValidTransition(status, "DECIDED")).isTrue();
		assertThat(type.isValidTransition(status, "REJECTED")).isTrue();
		assertThat(type.isValidTransition(status, "REVOKED")).isFalse();
		assertThat(type.isValidTransition(status, "REGISTERED")).isFalse();
	}

	// En komplettering granskas om, även när en handläggare redan tagit ärendet.
	@ParameterizedTest
	@CsvSource({
		"UNDER_MANUAL_REVIEW, AWAITING_SUPPLEMENTATION", "ONGOING, AWAITING_SUPPLEMENTATION", "ONGOING, UNDER_MANUAL_REVIEW"
	})
	void openErrandCanBeReviewedAgain(final String from, final String to) {
		assertThat(config.egensotningType().isValidTransition(from, to)).isTrue();
	}

	@Test
	void finalStatusesAreLocked() {
		final var type = config.egensotningType();
		final var expectedTargets = Map.of("DECIDED", Set.of("REVOKED"), "REJECTED", Set.<String>of(), "REVOKED", Set.<String>of());

		expectedTargets.forEach((from, targets) -> STATUSES.forEach(to -> assertThat(type.isValidTransition(from, to)).as("%s -> %s", from, to).isEqualTo(targets.contains(to))));
	}

	@Test
	void applicantIsRequiredAndBskOptional() {
		final var roles = config.egensotningRoles();

		assertThat(roles.typeSlug()).isEqualTo("EGENSOTNING");
		assertThat(roles.roles()).containsExactlyInAnyOrder(
			new RoleDefinition("APPLICANT", "Sökande", 1, true),
			new RoleDefinition("BSK", "Brandskyddskontrollant", 1, false));
	}

	@Test
	void citizenEmailSenderIsANewInstanceEachTime() {
		final var sender = EgensotningModuleConfig.citizenEmailSender(MEDELPAD);
		sender.setName("Ändrad");

		assertThat(EgensotningModuleConfig.citizenEmailSender(MEDELPAD).getName()).isEqualTo("Räddningstjänsten Medelpad");
		assertThat(EgensotningModuleConfig.citizenEmailSender(MEDELPAD).getAddress()).isEqualTo("noreply@sundsvall.se");
	}

	@Test
	void citizenEmailSenderIsTheForbund() {
		assertThat(EgensotningModuleConfig.citizenEmailSender(PROVFORBUND)).isEqualTo(new EmailSender().name("Räddningstjänsten Provbygden").address("noreply@provbygden.example"));
	}
}
