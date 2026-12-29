package se.sundsvall.rtjmanagement.types.egensotning.application.service;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.assertProblem;

class EgensotningDistrictValidatorTest {

	private static final List<String> DISTRICTS = List.of("Sundsvall", " Timrå ", "Ånge");

	@ParameterizedTest
	@ValueSource(strings = {
		"Sundsvall Testbyn 1:23", "SUNDSVALL TESTBYN 1:23", "  sundsvall\tTestbyn 1:23", "Timrå Testbyn 1:1", "ÅNGE TESTBYN 2:2", "Sundsvall"
	})
	void propertyInAllowedDistrict(final String fastighet) {
		assertThatCode(() -> EgensotningDistrictValidator.assertInAllowedDistrict(fastighet, DISTRICTS)).doesNotThrowAnyException();
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = {
		"", "   ", "Härnösand Testbyn 1:1", "Sundsvallby 1:1", "Testbyn Sundsvall 1:23"
	})
	void propertyOutsideAllowedDistricts(final String fastighet) {
		assertProblem(() -> EgensotningDistrictValidator.assertInAllowedDistrict(fastighet, DISTRICTS), BAD_REQUEST, "fel område", "Sundsvall", "Timrå", "Ånge");
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"UPPLANDS VÄSBY TESTBYN 1:1", " upplands  väsby\tTestbyn 1:1", "Upplands Väsby"
	})
	void municipalityNameWithSeveralWords(final String fastighet) {
		assertThatCode(() -> EgensotningDistrictValidator.assertInAllowedDistrict(fastighet, List.of("Upplands Väsby"))).doesNotThrowAnyException();
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"UPPLANDS TESTBYN 1:1", "UPPLANDS VÄSBYN 1:1"
	})
	void partOfMunicipalityNameIsNotEnough(final String fastighet) {
		assertProblem(() -> EgensotningDistrictValidator.assertInAllowedDistrict(fastighet, List.of("Upplands Väsby", " ")), BAD_REQUEST, "fel område");
	}

	@Test
	void noConfiguredDistrictsMeansNoRestriction() {
		assertThatCode(() -> EgensotningDistrictValidator.assertInAllowedDistrict("Härnösand Testbyn 1:1", List.of())).doesNotThrowAnyException();
		assertThatCode(() -> EgensotningDistrictValidator.assertInAllowedDistrict("Härnösand Testbyn 1:1", null)).doesNotThrowAnyException();
	}
}
