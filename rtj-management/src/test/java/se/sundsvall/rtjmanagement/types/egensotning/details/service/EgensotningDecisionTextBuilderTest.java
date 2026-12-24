package se.sundsvall.rtjmanagement.types.egensotning.details.service;

import java.util.Collections;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.model.EgensotningDetailsEntity;
import se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.integration.db.model.SotningsobjektEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.FASTIGHET;

class EgensotningDecisionTextBuilderTest {

	private static final String APPEAL = "överklagandet skickas till Medelpads Räddningstjänstförbund.";

	private static final List<SotningsobjektEntity> OBJEKT = List.of(
		SotningsobjektEntity.create().withTyp("Värmepanna").withFabrikat("CTC").withTillverkningsar(1998).withBransleslag("Ved").withBranslemangd("12 m³").withSotningsintervallVeckor(8),
		SotningsobjektEntity.create().withTyp("Kamin"));

	@Test
	void approvalListsPropertyObjectsAndLegalText() {
		final var text = EgensotningDecisionTextBuilder.buildApprovalDescription(details(null), OBJEKT);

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
	void rejectionHasMotivationAndAppealButNoConditions() {
		final var text = EgensotningDecisionTextBuilder.buildRejectionDocumentText(details(null));

		assertThat(text)
			.startsWith("Ansökan om egensotning avslås efter manuell granskning. Fastighet: " + FASTIGHET + ". ")
			.containsSubsequence(
				"3 kap. 4 § andra stycket lagen (2003:778)",
				"Motivering: räddningstjänsten bedömer efter manuell granskning att förutsättningarna",
				"kan överklagas")
			.doesNotContain("Villkor", "Sotningsobjekt som omfattas", "godkänd");
	}

	@Test
	void editedMotivationReplacesStandardText() {
		final var details = details("Egen motivering.");

		assertThat(EgensotningDecisionTextBuilder.buildApprovalDescription(details, OBJEKT))
			.contains("Motivering: Egen motivering. Villkor")
			.doesNotContain("räddningstjänsten bedömer");
		assertThat(EgensotningDecisionTextBuilder.buildRejectionDocumentText(details))
			.contains("Motivering: Egen motivering. Detta beslut kan överklagas")
			.doesNotContain("räddningstjänsten bedömer");
	}

	@Test
	void blankMotivationUsesStandardText() {
		assertThat(EgensotningDecisionTextBuilder.buildApprovalDescription(details(" "), OBJEKT)).contains("Motivering: räddningstjänsten bedömer");
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = " ")
	void missingPropertyIsLeftOut(final String fastighet) {
		final var details = details(null).withFastighetsbeteckning(fastighet);

		assertThat(EgensotningDecisionTextBuilder.buildApprovalDescription(details, null))
			.startsWith("Ansökan om egensotning godkänd. Beslutet är fattat")
			.contains("inga objekt angivna");
	}

	@Test
	void missingDetailsAndObjects() {
		assertThat(EgensotningDecisionTextBuilder.buildApprovalDescription(null, List.of())).doesNotContain("Fastighet:").contains("inga objekt angivna", "Motivering: räddningstjänsten");
	}

	@ParameterizedTest
	@CsvSource({
		"500, 0", "0, 4096", "500, 4096", "500, 1400"
	})
	void longTextIsShortenedWithoutLosingConditionsAndAppeal(final int objects, final int motivationLength) {
		final var many = Collections.nCopies(objects, SotningsobjektEntity.create().withTyp("Värmepanna"));
		final var details = details("m".repeat(motivationLength)).withFastighetsbeteckning("f".repeat(255));

		assertThat(EgensotningDecisionTextBuilder.buildApprovalDescription(details, many))
			.hasSizeLessThanOrEqualTo(4096)
			.contains("Motivering: ", "Villkor: (1)")
			.endsWith(APPEAL);
	}

	@Test
	void shortenedPartsAreMarked() {
		final var many = Collections.nCopies(500, SotningsobjektEntity.create().withTyp("Värmepanna"));

		assertThat(EgensotningDecisionTextBuilder.buildApprovalDescription(details("m".repeat(4096)), many))
			.containsPattern("Värmepanna samt ytterligare \\d+ enligt ansökan\\. Motivering: m{1500}… \\(hela motiveringen finns i beslutsdokumentet\\)\\. Villkor");
	}

	@Test
	void documentTextIsNeverShortened() {
		final var many = Collections.nCopies(500, SotningsobjektEntity.create().withTyp("Värmepanna"));
		final var details = details("m".repeat(4096));

		assertThat(EgensotningDecisionTextBuilder.buildApprovalDocumentText(details, many))
			.contains(String.join("; ", Collections.nCopies(500, "Värmepanna")) + ". Motivering: " + "m".repeat(4096) + " Villkor")
			.endsWith(APPEAL);
		assertThat(EgensotningDecisionTextBuilder.buildRejectionDocumentText(details))
			.contains("Motivering: " + "m".repeat(4096) + " Detta beslut kan överklagas")
			.endsWith(APPEAL);
	}

	private static EgensotningDetailsEntity details(final String motivering) {
		return EgensotningDetailsEntity.create().withFastighetsbeteckning(FASTIGHET).withMotivering(motivering);
	}
}
