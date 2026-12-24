package se.sundsvall.rtjmanagement.types.egensotning.details.integration.templating;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.stakeholders.api.model.Stakeholder;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.model.EgensotningDetailsEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.CALLS_REAL_METHODS;
import static org.mockito.Mockito.mockStatic;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.FASTIGHET;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.PERSONNUMMER;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.errand;

class MottagningsbevisTemplatingMapperTest {

	private static final LocalDate TODAY = LocalDate.of(2026, 12, 31);

	private final MottagningsbevisTemplatingMapper mapper = new MottagningsbevisTemplatingMapper("mottagningsbevis");

	@Test
	void allParameters() {
		final var details = EgensotningDetailsEntity.create().withPersonnummer(PERSONNUMMER).withFastighetsbeteckning(FASTIGHET).withPropertyAddress("Testgatan 1");
		final var applicant = Stakeholder.create().withFirstName("Testa").withLastName("Testsson").withAddress("Hemgatan 2").withCity("Sundsvall").withExternalId("annat");

		final var request = today(() -> mapper.toRenderRequest(errand("UNDER_MANUAL_REVIEW").withAssignedUserId("bsk-1"), details, applicant));

		assertThat(request.getIdentifier()).isEqualTo("mottagningsbevis");
		assertThat(request.getParameters()).isEqualTo(Map.of(
			"applicantName", "Testa Testsson",
			"applicantAddress", "Hemgatan 2",
			"applicantCity", "Sundsvall",
			"personnummer", PERSONNUMMER,
			"fastighetsbeteckning", FASTIGHET,
			"propertyAddress", "Testgatan 1",
			"errandNumber", "EGS-2026-0001",
			"handlaggare", "bsk-1",
			"date", "2026-12-31"));
	}

	@Test
	void missingValuesBecomeEmptyText() {
		final var parameters = today(() -> mapper.toRenderRequest(null, null, null)).getParameters();

		assertThat(parameters).hasSize(9).containsEntry("date", "2026-12-31");
		assertThat(parameters.entrySet()).filteredOn(entry -> !entry.getKey().equals("date")).allSatisfy(entry -> assertThat(entry.getValue()).isEqualTo(""));
	}

	@Test
	void applicantFallbacks() {
		final var applicant = Stakeholder.create().withOrganizationName("Testföreningen").withExternalId(PERSONNUMMER);

		assertThat(mapper.toRenderRequest(null, EgensotningDetailsEntity.create(), applicant).getParameters())
			.containsEntry("applicantName", "Testföreningen")
			.containsEntry("personnummer", PERSONNUMMER);
	}

	private static <T> T today(final Supplier<T> action) {
		final var zone = ZoneId.systemDefault();
		try (final var clock = mockStatic(LocalDate.class, CALLS_REAL_METHODS)) {
			clock.when(() -> LocalDate.now(zone)).thenReturn(TODAY);
			return action.get();
		}
	}
}
