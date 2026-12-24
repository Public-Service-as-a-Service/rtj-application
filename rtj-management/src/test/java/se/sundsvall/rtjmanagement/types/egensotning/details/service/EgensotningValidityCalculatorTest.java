package se.sundsvall.rtjmanagement.types.egensotning.details.service;

import java.time.LocalDate;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;

class EgensotningValidityCalculatorTest {

	@ParameterizedTest
	@CsvSource({
		"2026-01-01,6,2032-03-01",
		"2026-03-01,6,2032-03-01",
		"2026-03-02,6,2032-06-01",
		"2026-06-01,6,2032-06-01",
		"2026-06-02,6,2032-09-01",
		"2026-09-02,6,2032-12-01",
		"2026-12-01,6,2032-12-01",
		"2026-12-02,6,2033-03-01",
		"2026-12-31,6,2033-03-01",
		"2028-02-29,1,2029-03-01"
	})
	void expiresOnNextFixedDate(final LocalDate validFrom, final int years, final LocalDate expected) {
		assertThat(EgensotningValidityCalculator.computeValidUntil(validFrom, years)).isEqualTo(expected);
	}

	@ParameterizedTest
	@ValueSource(ints = {
		0, -1
	})
	void noYearsMeansUntilFurtherNotice(final int years) {
		assertThat(EgensotningValidityCalculator.computeValidUntil(LocalDate.of(2026, 1, 1), years)).isNull();
	}
}
