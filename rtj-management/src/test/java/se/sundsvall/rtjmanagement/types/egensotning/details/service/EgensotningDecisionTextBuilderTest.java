package se.sundsvall.rtjmanagement.types.egensotning.details.service;

import java.util.Collections;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import se.sundsvall.rtjmanagement.forbund.Forbund;
import se.sundsvall.rtjmanagement.forbund.Giltighet;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.model.EgensotningDetailsEntity;
import se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.integration.db.model.SotningsobjektEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.MEDELPAD;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.PROVFORBUND;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.FASTIGHET;

class EgensotningDecisionTextBuilderTest {

	private static final String APPEAL = "överklagandet skickas till Medelpads Räddningstjänstförbund.";

	private static final List<SotningsobjektEntity> OBJEKT = List.of(
		SotningsobjektEntity.create().withTyp("Värmepanna").withFabrikat("CTC").withTillverkningsar(1998).withBransleslag("Ved").withBranslemangd("12 m³").withSotningsintervallVeckor(8),
		SotningsobjektEntity.create().withTyp("Kamin"));

	@Test
	void approvalListsPropertyObjectsAndLegalText() {
		final var text = EgensotningDecisionTextBuilder.buildApprovalDescription(details(null), OBJEKT, MEDELPAD);

		assertThat(text)
			.startsWith("Ansökan om egensotning godkänd. Fastighet: " + FASTIGHET + ". ")
			.containsSubsequence(
				"3 kap. 4 § andra stycket lagen (2003:778)",
				"Sotningsobjekt som omfattas: Värmepanna, fabrikat CTC, tillv. 1998, bränsle Ved, mängd 12 m³, sotningsintervall 8 veckor; Kamin.",
				"Motivering: räddningstjänsten bedömer att rengöring",
				"Villkor: (1)",
				"kan överklagas skriftligt till Länsstyrelsen i Västernorrlands län inom tre (3) veckor");
	}

	@Test
	void documentHasOnlyTheMotivation() {
		assertThat(EgensotningDecisionTextBuilder.documentMotivering(details(null), true)).startsWith("Räddningstjänsten bedömer att rengöring").endsWith("konstruktion och funktion.");
		assertThat(EgensotningDecisionTextBuilder.documentMotivering(details(null), false)).startsWith("Räddningstjänsten bedömer efter manuell granskning").endsWith("inte är uppfyllda.");
	}

	@Test
	void editedMotivationReplacesStandardText() {
		final var details = details("Egen motivering.");

		assertThat(EgensotningDecisionTextBuilder.buildApprovalDescription(details, OBJEKT, MEDELPAD))
			.contains("Motivering: Egen motivering. Villkor")
			.doesNotContain("räddningstjänsten bedömer");
		assertThat(EgensotningDecisionTextBuilder.documentMotivering(details, true)).isEqualTo("Egen motivering.");
		assertThat(EgensotningDecisionTextBuilder.documentMotivering(details, false)).isEqualTo("Egen motivering.");
	}

	@Test
	void blankMotivationUsesStandardText() {
		assertThat(EgensotningDecisionTextBuilder.buildApprovalDescription(details(" "), OBJEKT, MEDELPAD)).contains("Motivering: räddningstjänsten bedömer");
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = " ")
	void missingPropertyIsLeftOut(final String fastighet) {
		final var details = details(null).withFastighetsbeteckning(fastighet);

		assertThat(EgensotningDecisionTextBuilder.buildApprovalDescription(details, null, MEDELPAD))
			.startsWith("Ansökan om egensotning godkänd. Beslutet är fattat")
			.contains("inga objekt angivna");
	}

	@Test
	void missingDetailsAndObjects() {
		assertThat(EgensotningDecisionTextBuilder.buildApprovalDescription(null, List.of(), MEDELPAD)).doesNotContain("Fastighet:").contains("inga objekt angivna", "Motivering: räddningstjänsten");
	}

	@ParameterizedTest
	@CsvSource({
		"500, 0", "0, 4096", "500, 4096", "500, 1400"
	})
	void longTextIsShortenedWithoutLosingConditionsAndAppeal(final int objects, final int motivationLength) {
		final var many = Collections.nCopies(objects, SotningsobjektEntity.create().withTyp("Värmepanna"));
		final var details = details("m".repeat(motivationLength)).withFastighetsbeteckning("f".repeat(255));

		assertThat(EgensotningDecisionTextBuilder.buildApprovalDescription(details, many, MEDELPAD))
			.hasSizeLessThanOrEqualTo(4096)
			.contains("Motivering: ", "Villkor: (1)")
			.endsWith(APPEAL);
	}

	@Test
	void shortenedPartsAreMarked() {
		final var many = Collections.nCopies(500, SotningsobjektEntity.create().withTyp("Värmepanna"));

		assertThat(EgensotningDecisionTextBuilder.buildApprovalDescription(details("m".repeat(4096)), many, MEDELPAD))
			.containsPattern("Värmepanna samt ytterligare \\d+ enligt ansökan\\. Motivering: m{1500}… \\(hela motiveringen finns i beslutsdokumentet\\)\\. Villkor");
	}

	@Test
	void documentMotivationIsNeverShortened() {
		assertThat(EgensotningDecisionTextBuilder.documentMotivering(details("M".repeat(4096)), true)).isEqualTo("M".repeat(4096));
	}

	private static EgensotningDetailsEntity details(final String motivering) {
		return EgensotningDetailsEntity.create().withFastighetsbeteckning(FASTIGHET).withMotivering(motivering);
	}

	@Test
	void otherForbundUsesTheCountyOfTheProperty() {
		final var details = details(null);

		assertThat(EgensotningDecisionTextBuilder.buildApprovalDescription(details.withFastighetsbeteckning("PROVSTAD TESTBY 1:1"), OBJEKT, PROVFORBUND)).contains("till Länsstyrelsen i Provlän inom");
		assertThat(EgensotningDecisionTextBuilder.buildApprovalDescription(details.withFastighetsbeteckning("NORRA PROVKÖPING TESTBY 1:1"), OBJEKT, PROVFORBUND))
			.contains("till Länsstyrelsen i Norra Provlän inom")
			.endsWith("skickas till Provbygdens Räddningstjänstförbund.")
			.doesNotContain("Medelpad", "Västernorrland");
	}

	@Test
	void validityFollowsTheForbund() {
		final var tillsVidare = new Forbund("Namn", "Förbundet", "a@b.example", "smtp", PROVFORBUND.kommuner(), new Giltighet(0, 5, 3, List.of()));

		assertThat(EgensotningDecisionTextBuilder.buildApprovalDescription(details(null), OBJEKT, MEDELPAD))
			.contains("Villkor: (1) medgivandet gäller i sex (6) år från beslutsdatum och måste därefter förnyas genom ny ansökan, och kan återkallas dessförinnan om brandskyddskontroll visar brister, (2) utförda");
		assertThat(EgensotningDecisionTextBuilder.buildApprovalDescription(details(null), OBJEKT, PROVFORBUND)).contains("(1) medgivandet gäller i fyra (4) år från");
		assertThat(EgensotningDecisionTextBuilder.buildApprovalDescription(details(null), OBJEKT, tillsVidare))
			.contains("(1) medgivandet gäller tills vidare och kan återkallas om brandskyddskontroll visar brister, (2) utförda");
	}
}
