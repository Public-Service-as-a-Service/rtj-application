package se.sundsvall.rtjmanagement.types.brandfarligvara.details.service;

import java.math.BigDecimal;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import se.sundsvall.rtjmanagement.types.brandfarligvara.details.integration.db.model.BrandfarligVaraDetailsEntity;
import se.sundsvall.rtjmanagement.types.brandfarligvara.hazardousgoods.integration.db.model.HazardousGoodsProductEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.MEDELPAD;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.PROVFORBUND;
import static se.sundsvall.rtjmanagement.types.brandfarligvara.details.service.BrandfarligVaraDecisionTextBuilder.buildApprovalDescription;

class BrandfarligVaraDecisionTextBuilderTest {

	private static final int MAX_LENGTH = 4096; // kolumnen decision.description
	private static final String SCOPE = "Tillståndet omfattar följande brandfarliga varor: ";

	@Test
	void containsAllPartsOfTheDecision() {
		final var text = buildApprovalDescription(BrandfarligVaraDetailsEntity.create().withFastighetsbeteckning("Testby 1:23"), List.of(product("Aspen 4")), MEDELPAD);

		assertThat(text)
			.startsWith("Tillstånd till hantering av brandfarlig vara beviljas. Hanteringsplats: Testby 1:23. ")
			.containsSubsequence(
				"16–19 §§ lagen (2010:1011)",
				SCOPE + "Aspen 4. ",
				"Tillståndet gäller i fem (5) år",
				"Villkor: ",
				"kan överklagas skriftligt till Länsstyrelsen i Västernorrlands län inom tre (3) veckor")
			.endsWith("Medelpads Räddningstjänstförbund.");
	}

	@ParameterizedTest
	@NullAndEmptySource
	@ValueSource(strings = " ")
	void leavesOutMissingFastighetsbeteckning(final String fastighet) {
		assertThat(buildApprovalDescription(BrandfarligVaraDetailsEntity.create().withFastighetsbeteckning(fastighet), List.of(), MEDELPAD)).doesNotContain("Hanteringsplats");
	}

	@Test
	void leavesOutFastighetsbeteckningWhenDetailsAreMissing() {
		assertThat(buildApprovalDescription(null, List.of(), MEDELPAD)).doesNotContain("Hanteringsplats").doesNotContain("null");
	}

	@ParameterizedTest
	@NullAndEmptySource
	void statesThatNoProductsAreGiven(final List<HazardousGoodsProductEntity> products) {
		assertThat(buildApprovalDescription(null, products, MEDELPAD)).contains(SCOPE + "inga varor angivna. ");
	}

	@Test
	void describesProductsWithAllFields() {
		final var full = product("Aspen 4")
			.withCategory("LIQUID")
			.withQuantity(new BigDecimal("1.500E+3"))
			.withQuantityUnit("L")
			.withFlashPoint(new BigDecimal("-4.5"))
			.withStorageType("CISTERN")
			.withStorageLocation("UNDERGROUND");
		final var withoutUnit = product("Annan vara").withQuantity(new BigDecimal("2"));

		assertThat(buildApprovalDescription(null, List.of(full, withoutUnit), MEDELPAD))
			.contains(SCOPE + "brandfarlig vätska, Aspen 4, mängd 1500 L, flampunkt -4.5 °C, förvaring CISTERN, UNDERGROUND; Annan vara, mängd 2. ");
	}

	@ParameterizedTest
	@CsvSource({
		"GAS,brandfarlig gas", "LIQUID,brandfarlig vätska", "AEROSOL,aerosol", "REACTIVE,brandreaktiv vara", "OKÄND,OKÄND"
	})
	void categoryIsWrittenInSwedish(final String category, final String expected) {
		assertThat(buildApprovalDescription(null, List.of(product("Vara").withCategory(category)), MEDELPAD)).contains(SCOPE + expected + ", Vara. ");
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
			.startsWith("Tillstånd till hantering av brandfarlig vara beviljas.")
			.contains("Vara 0; Vara 1; Vara 2")
			.containsPattern("samt ytterligare \\d+ enligt ansökan\\. Tillståndet gäller")
			.contains("Villkor: ", "kan överklagas skriftligt")
			.endsWith("Medelpads Räddningstjänstförbund.");
	}

	private static HazardousGoodsProductEntity product(final String name) {
		return HazardousGoodsProductEntity.create().withProductName(name);
	}

	@Test
	void otherForbundUsesTheCountyOfTheProperty() {
		final var text = buildApprovalDescription(BrandfarligVaraDetailsEntity.create().withFastighetsbeteckning("NORRA PROVKÖPING TESTBY 1:23"), List.of(), PROVFORBUND);

		assertThat(text)
			.endsWith("till Länsstyrelsen i Norra Provlän inom tre (3) veckor från delgivning; överklagandet skickas till Provbygdens Räddningstjänstförbund.")
			.doesNotContain("Medelpad", "Västernorrland");
	}

	@Test
	void validityFollowsTheForbund() {
		assertThat(buildApprovalDescription(null, List.of(), PROVFORBUND)).contains(". Tillståndet gäller i tio (10) år från beslutsdatum").doesNotContain("1 mars");
	}
}
