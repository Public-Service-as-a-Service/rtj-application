package se.sundsvall.rtjmanagement.permit.service;

import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThat;

class PermitValidityCalculatorTest {

	// 5 år för brandfarlig vara och 3 år för explosiv, framflyttat till nästa 1 mars, juni, september eller december.
	@ParameterizedTest
	@CsvSource({
		"2026-01-15, EXPLOSIV_VARA, 2029-03-01",
		"2026-03-01, EXPLOSIV_VARA, 2029-03-01",
		"2026-03-02, EXPLOSIV_VARA, 2029-06-01",
		"2026-08-31, BRANDFARLIG_VARA, 2031-09-01",
		"2026-12-01, BRANDFARLIG_VARA, 2031-12-01",
		"2026-12-02, BRANDFARLIG_VARA, 2032-03-01",
		"2024-02-29, BRANDFARLIG_VARA, 2029-03-01"
	})
	void computeValidUntil(final LocalDate validFrom, final String type, final LocalDate expected) {
		assertThat(PermitValidityCalculator.computeValidUntil(validFrom, type)).isEqualTo(expected);
	}

	@Test
	void defaultYears() {
		assertThat(PermitValidityCalculator.defaultYears("EXPLOSIV_VARA")).isEqualTo(3);
		assertThat(PermitValidityCalculator.defaultYears("BRANDFARLIG_VARA")).isEqualTo(5);
		assertThat(PermitValidityCalculator.defaultYears(null)).isEqualTo(5);
	}
}
