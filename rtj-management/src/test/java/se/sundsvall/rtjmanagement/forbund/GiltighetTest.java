package se.sundsvall.rtjmanagement.forbund;

import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThat;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.MEDELPAD;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.PROVFORBUND;

class GiltighetTest {

	private static final LocalDate DAG = LocalDate.of(2026, 5, 5);

	@ParameterizedTest
	@CsvSource({
		"2026-01-15, EXPLOSIV_VARA, 2029-01-15",
		"2026-03-01, EXPLOSIV_VARA, 2029-03-01",
		"2026-03-02, EXPLOSIV_VARA, 2029-03-02",
		"2028-02-29, EXPLOSIV_VARA, 2031-02-28",
		"2026-08-31, BRANDFARLIG_VARA, 2031-09-01",
		"2026-12-01, BRANDFARLIG_VARA, 2031-12-01",
		"2026-12-02, BRANDFARLIG_VARA, 2032-03-01",
		"2024-02-29, BRANDFARLIG_VARA, 2029-03-01",
		"2026-12-01, , 2031-12-01"
	})
	void permitsInMedelpad(final LocalDate fran, final String type, final LocalDate expected) {
		assertThat(MEDELPAD.giltighet().tillstandTill(fran, type)).isEqualTo(expected);
	}

	@ParameterizedTest
	@CsvSource({
		"2026-01-01, 2032-03-01",
		"2026-03-01, 2032-03-01",
		"2026-03-02, 2032-06-01",
		"2026-06-02, 2032-09-01",
		"2026-09-02, 2032-12-01",
		"2026-12-02, 2033-03-01",
		"2028-02-29, 2034-03-01"
	})
	void egenSotningInMedelpad(final LocalDate fran, final LocalDate expected) {
		assertThat(MEDELPAD.giltighet().egenSotningTill(fran)).isEqualTo(expected);
	}

	@Test
	void anotherForbundHasItsOwnValues() {
		final var giltighet = PROVFORBUND.giltighet();

		assertThat(giltighet.egenSotningTill(DAG)).isEqualTo("2030-07-01");
		assertThat(giltighet.tillstandTill(DAG, "BRANDFARLIG_VARA")).isEqualTo("2036-07-01");
		assertThat(giltighet.tillstandTill(LocalDate.of(2026, 7, 2), "EXPLOSIV_VARA")).isEqualTo("2029-01-15");
		assertThat(giltighet.egenSotningText()).isEqualTo("fyra (4) år");
		assertThat(giltighet.brandfarligVaraText()).isEqualTo("Tillståndet gäller i tio (10) år från beslutsdatum, dock längst till nästkommande fasta datum (15 januari eller 1 juli).");
		assertThat(giltighet.explosivVaraText()).isEqualTo("Tillståndet gäller i högst två (2) år (19 b § LBE), dock längst till nästkommande fasta datum (15 januari eller 1 juli).");
	}

	/** De granskade texterna får inte ändras. */
	@Test
	void textsInMedelpad() {
		final var giltighet = MEDELPAD.giltighet();

		assertThat(giltighet.egenSotningText()).isEqualTo("sex (6) år");
		assertThat(giltighet.brandfarligVaraText()).isEqualTo("Tillståndet gäller i fem (5) år från beslutsdatum, dock längst till nästkommande fasta datum (1 mars, 1 juni, 1 september eller 1 december).");
		assertThat(giltighet.explosivVaraText()).isEqualTo("Tillståndet gäller i högst tre (3) år (19 b § LBE).");
	}

	@Test
	void withoutFixedDatesTheLastDayIsTheSameDate() {
		final var giltighet = new Giltighet(20, 1, 1, List.of());

		assertThat(giltighet.egenSotningTill(DAG)).isEqualTo("2046-05-05");
		assertThat(giltighet.tillstandTill(DAG, "BRANDFARLIG_VARA")).isEqualTo("2027-05-05");
		assertThat(giltighet.egenSotningText()).isEqualTo("20 år");
		assertThat(giltighet.brandfarligVaraText()).isEqualTo("Tillståndet gäller i ett (1) år från beslutsdatum.");
	}

	@Test
	void oneFixedDate() {
		final var giltighet = new Giltighet(1, 1, 1, List.of("12-31"));

		assertThat(giltighet.egenSotningTill(DAG)).isEqualTo("2027-12-31");
		assertThat(giltighet.explosivVaraText()).endsWith("fasta datum (31 december).");
	}

	/** Ett förbund med kortare tid flyttar till ett fast datum, men aldrig förbi tre år (19 b § LBE). */
	@Test
	void explosivVaraNeverExceedsThreeYears() {
		final var giltighet = new Giltighet(1, 1, 2, List.of("05-05"));

		assertThat(giltighet.tillstandTill(DAG.plusDays(1), "EXPLOSIV_VARA")).isEqualTo("2029-05-05");
		assertThat(Giltighet.exceedsLegalMaximum(DAG, LocalDate.of(2029, 5, 5), "EXPLOSIV_VARA")).isFalse();
		assertThat(Giltighet.exceedsLegalMaximum(DAG, LocalDate.of(2029, 5, 6), "EXPLOSIV_VARA")).isTrue();
		assertThat(Giltighet.exceedsLegalMaximum(DAG, LocalDate.of(2031, 5, 6), "BRANDFARLIG_VARA")).isFalse();
	}

	@Test
	void zeroYearsMeansUntilFurtherNotice() {
		final var giltighet = new Giltighet(0, 5, 3, List.of("03-01"));

		assertThat(giltighet.egenSotningTill(DAG)).isNull();
		assertThat(giltighet.egenSotningText()).isEmpty();
	}
}
