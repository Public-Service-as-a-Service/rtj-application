package se.sundsvall.rtjmanagement.types.explosivvara.details.service;

import java.math.BigDecimal;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import se.sundsvall.rtjmanagement.types.explosivvara.details.integration.db.model.ExplosivVaraDetailsEntity;
import se.sundsvall.rtjmanagement.types.explosivvara.explosivgoods.integration.db.model.ExplosivGoodsProductEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.MEDELPAD;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.PROVFORBUND;
import static se.sundsvall.rtjmanagement.types.explosivvara.details.service.ExplosivVaraDecisionTextBuilder.buildApprovalDescription;

class ExplosivVaraDecisionTextBuilderTest {

	private static final int MAX_LENGTH = 4096; // kolumnen decision.description
	private static final String SCOPE = "Tillståndet omfattar följande explosiva varor: ";

	@Test
	void containsAllPartsOfTheDecision() {
		final var text = buildApprovalDescription(ExplosivVaraDetailsEntity.create().withFastighetsbeteckning("Testby 1:23"), List.of(product("Dynamit")), MEDELPAD);

		assertThat(text)
			.startsWith("Tillstånd till hantering av explosiv vara beviljas. Hanteringsplats: Testby 1:23. ")
			.containsSubsequence(
				"16 och 19 §§ lagen (2010:1011)",
				SCOPE + "Dynamit. ",
				"Tillståndet gäller i högst tre (3) år",
				"Godkända föreståndare och deltagare anges i bilaga",
				"NATEV",
				"Villkor: ",
				"kan överklagas skriftligt till Länsstyrelsen i Västernorrlands län inom tre (3) veckor")
			.endsWith("Medelpads Räddningstjänstförbund.");
	}

	@ParameterizedTest
	@NullAndEmptySource
	@ValueSource(strings = " ")
	void leavesOutMissingFastighetsbeteckning(final String fastighet) {
		assertThat(buildApprovalDescription(ExplosivVaraDetailsEntity.create().withFastighetsbeteckning(fastighet), List.of(), MEDELPAD)).doesNotContain("Hanteringsplats");
	}

	@Test
	void leavesOutFastighetsbeteckningWhenDetailsAreMissing() {
		assertThat(buildApprovalDescription(null, List.of(), MEDELPAD)).doesNotContain("Hanteringsplats").doesNotContain("null");
	}

	@ParameterizedTest
	@NullAndEmptySource
	void statesThatNoProductsAreGiven(final List<ExplosivGoodsProductEntity> products) {
		assertThat(buildApprovalDescription(null, products, MEDELPAD)).contains(SCOPE + "inga varor angivna. ");
	}

	@Test
	void describesProductsWithAllFields() {
		final var full = product("Dynamit")
			.withHazardClass("1.1")
			.withQuantity(new BigDecimal("1.500E+3"))
			.withQuantityUnit("KG")
			.withStorageType("MAGAZINE")
			.withStorageLocation("UNDERGROUND");
		final var withoutUnit = product("Annan vara").withQuantity(new BigDecimal("2"));

		assertThat(buildApprovalDescription(null, List.of(full, withoutUnit), MEDELPAD))
			.contains(SCOPE + "riskgrupp 1.1, Dynamit, mängd 1500 KG, förvaring MAGAZINE, UNDERGROUND; Annan vara, mängd 2. ");
	}

	@Test
	void textThatExactlyFitsIsNotShortened() {
		final var lengthWithoutName = buildApprovalDescription(null, List.of(product("x")), MEDELPAD).length() - 1;

		assertThat(buildApprovalDescription(null, List.of(product("x".repeat(MAX_LENGTH - lengthWithoutName))), MEDELPAD))
			.hasSize(MAX_LENGTH)
			.endsWith("Medelpads Räddningstjänstförbund.");
	}

	@Test
	void longTextIsShortenedToFitTheDatabaseColumn() {
		final var products = IntStream.range(0, 500).mapToObj(i -> product("Vara " + i)).toList();

		assertThat(buildApprovalDescription(null, products, MEDELPAD))
			.hasSizeLessThanOrEqualTo(MAX_LENGTH)
			.startsWith("Tillstånd till hantering av explosiv vara beviljas.")
			.contains("Vara 0; Vara 1; Vara 2")
			.containsPattern("samt ytterligare \\d+ enligt ansökan\\. Tillståndet gäller")
			.contains("Villkor: ", "kan överklagas skriftligt")
			.endsWith("Medelpads Räddningstjänstförbund.");
	}

	private static ExplosivGoodsProductEntity product(final String name) {
		return ExplosivGoodsProductEntity.create().withProductName(name);
	}

	@Test
	void otherForbundUsesTheCountyOfTheProperty() {
		final var text = buildApprovalDescription(ExplosivVaraDetailsEntity.create().withFastighetsbeteckning("NORRA PROVKÖPING TESTBY 1:23"), List.of(), PROVFORBUND);

		assertThat(text)
			.endsWith("till Länsstyrelsen i Norra Provlän inom tre (3) veckor från delgivning; överklagandet skickas till Provbygdens Räddningstjänstförbund.")
			.doesNotContain("Medelpad", "Västernorrland");
	}

	@Test
	void validityFollowsTheForbund() {
		assertThat(buildApprovalDescription(null, List.of(), PROVFORBUND)).contains(". Tillståndet gäller i högst två (2) år (19 b § LBE)").doesNotContain("1 mars");
	}
}
