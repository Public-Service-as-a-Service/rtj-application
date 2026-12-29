package se.sundsvall.rtjmanagement.types.egensotning.details.service.mapper;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.shared.DecisionRecorded;
import se.sundsvall.rtjmanagement.stakeholders.api.model.Stakeholder;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.model.EgensotningDetailsEntity;
import se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.integration.db.model.SotningsobjektEntity;

import static java.util.Map.entry;
import static org.assertj.core.api.Assertions.assertThat;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.EMAIL;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.ERRAND_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.FASTIGHET;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.PERSONNUMMER;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.errand;

class EgensotningBeslutMapperTest {

	private static final String MASKED = PERSONNUMMER.replaceAll("\\D", "").replaceAll("\\d{4}$", "-XXXX");
	private static final DecisionRecorded EMPTY_EVENT = new DecisionRecorded(null, ERRAND_ID, "EGENSOTNING", null, null, null, null);

	private final EgensotningBeslutMapper mapper = new EgensotningBeslutMapper();

	@Test
	void allParameters() {
		final var event = new DecisionRecorded("beslut-1", ERRAND_ID, "EGENSOTNING", "APPROVED", "gammal", "bsk-1", OffsetDateTime.parse("2026-12-31T23:30:00+01:00"));
		final var details = EgensotningDetailsEntity.create().withPersonnummer(PERSONNUMMER).withFastighetsbeteckning(FASTIGHET).withPropertyAddress("Testgatan 1");
		final var objekt = SotningsobjektEntity.create().withTyp("Kamin").withFabrikat("CTC").withTillverkningsar(1998).withBransleslag("Ved").withBranslemangd("3 m³").withSotningsintervallVeckor(8);
		final var applicant = Stakeholder.create().withFirstName("Testa").withLastName("Testsson").withExternalId("annat");

		final var parameters = mapper.toParameters(event, errand("DECIDED"), details, List.of(objekt), applicant, "Beslutstext");

		assertThat(parameters).containsOnly(
			entry("approved", true),
			entry("outcome", "APPROVED"),
			entry("decisionId", "beslut-1"),
			entry("decisionDate", "2026-12-31"),
			entry("decidedBy", "bsk-1"),
			entry("decisionText", "Beslutstext"),
			entry("errandNumber", "EGS-2026-0001"),
			entry("applicantEmail", EMAIL),
			entry("applicantName", "Testa Testsson"),
			entry("personnummer", MASKED),
			entry("fastighetsbeteckning", FASTIGHET),
			entry("propertyAddress", "Testgatan 1"),
			entry("sotningsobjekt", List.of(Map.of("typ", "Kamin", "fabrikat", "CTC", "tillverkningsar", "1998", "bransleslag", "Ved", "branslemangd", "3 m³", "sotningsintervallVeckor", "8"))));
	}

	@Test
	void missingValuesBecomeEmptyText() {
		final var parameters = mapper.toParameters(EMPTY_EVENT, null, null, null, null, null);

		assertThat(parameters).containsEntry("approved", false).containsEntry("sotningsobjekt", List.of()).hasSize(13);
		assertThat(parameters.entrySet()).filteredOn(entry -> entry.getValue() instanceof String).hasSize(11).allSatisfy(entry -> assertThat(entry.getValue()).isEqualTo(""));
	}

	@Test
	void missingObjectValuesBecomeEmptyText() {
		final var parameters = mapper.toParameters(EMPTY_EVENT, null, null, List.of(SotningsobjektEntity.create()), null, null);

		assertThat(parameters).containsEntry("sotningsobjekt", List.of(Map.of("typ", "", "fabrikat", "", "tillverkningsar", "", "bransleslag", "", "branslemangd", "", "sotningsintervallVeckor", "")));
	}

	@Test
	void applicantFallbacks() {
		final var applicant = Stakeholder.create().withOrganizationName("Testföreningen").withExternalId(PERSONNUMMER);

		final var parameters = mapper.toParameters(EMPTY_EVENT, null, EgensotningDetailsEntity.create().withPersonnummer(" "), null, applicant, null);

		assertThat(parameters).containsEntry("applicantName", "Testföreningen").containsEntry("personnummer", MASKED);
	}
}
