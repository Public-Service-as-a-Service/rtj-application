package se.sundsvall.rtjmanagement.types.egensotning.details.service.mapper;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThat;

class PersonnummerMaskTest {

	@ParameterizedTest
	@CsvSource({
		"191212121212, 19121212-XXXX", "19121212-1212, 19121212-XXXX", "121212-1212, 121212-XXXX", "121212+1212, 121212-XXXX", "12, XXXXXXXX-XXXX", "'', ''", "' ', ''"
	})
	void lastFourDigitsAreHidden(final String personnummer, final String expected) {
		assertThat(PersonnummerMask.mask(personnummer)).isEqualTo(expected);
	}
}
