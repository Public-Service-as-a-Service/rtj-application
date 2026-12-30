package se.sundsvall.rtjmanagement.forbund;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import se.sundsvall.rtjmanagement.forbund.Forbund.Kommun;

import static org.assertj.core.api.Assertions.assertThat;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.MEDELPAD;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.PROVFORBUND;

class ForbundTest {

	@ParameterizedTest
	@CsvSource({
		"Sundsvall Testbyn 1:23, Sundsvall", "SUNDSVALL TESTBYN 1:23, Sundsvall", "'  sundsvall\tTestbyn 1:23', Sundsvall", "Timrå Testbyn 1:1, Timrå", "ÅNGE TESTBYN 2:2, Ånge", "Sundsvall, Sundsvall"
	})
	void municipalityIsTheBeginningOfTheProperty(final String fastighet, final String kommun) {
		assertThat(MEDELPAD.kommunFor(fastighet)).map(Kommun::namn).hasValue(kommun);
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = {
		"", "   ", "Härnösand Testbyn 1:1", "Sundsvallby 1:1", "Testbyn Sundsvall 1:23"
	})
	void propertyOutsideTheForbundHasNoMunicipality(final String fastighet) {
		assertThat(MEDELPAD.kommunFor(fastighet)).isEmpty();
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"NORRA PROVKÖPING TESTBYN 1:1", " norra  provköping\tTestbyn 1:1", "Norra Provköping"
	})
	void municipalityNameWithSeveralWords(final String fastighet) {
		assertThat(PROVFORBUND.kommunFor(fastighet)).map(Kommun::namn).hasValue("Norra Provköping");
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"NORRA TESTBYN 1:1", "NORRA PROVKÖPINGEN 1:1"
	})
	void partOfMunicipalityNameIsNotEnough(final String fastighet) {
		assertThat(PROVFORBUND.kommunFor(fastighet)).isEmpty();
	}

	@Test
	void longestMunicipalityNameWins() {
		final var forbund = new Forbund("Namn", "Formellt namn", "a@b.example", "smtp", List.of(new Kommun("Prov", "Länsstyrelsen A"), new Kommun("Prov Norra", "Länsstyrelsen B"), new Kommun("Prov", "Länsstyrelsen C")), MEDELPAD.giltighet());

		assertThat(forbund.lansstyrelseFor("PROV NORRA TESTBYN 1:1")).isEqualTo("Länsstyrelsen B");
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = {
		"SUNDSVALL TESTBYN 1:1", "TESTBYN 1:1"
	})
	void forbundInOneCountyAlwaysHasTheSameLansstyrelse(final String fastighet) {
		assertThat(MEDELPAD.lansstyrelseFor(fastighet)).isEqualTo("Länsstyrelsen i Västernorrlands län");
	}

	@Test
	void forbundInSeveralCountiesNeverPointsOutTheWrongLansstyrelse() {
		assertThat(PROVFORBUND.lansstyrelseFor("PROVSTAD TESTBYN 1:1")).isEqualTo("Länsstyrelsen i Provlän");
		assertThat(PROVFORBUND.lansstyrelseFor("NORRA PROVKÖPING TESTBYN 1:1")).isEqualTo("Länsstyrelsen i Norra Provlän");
		assertThat(PROVFORBUND.lansstyrelseFor("TESTBYN 1:1")).isEqualTo("länsstyrelsen i det län där fastigheten ligger");
	}
}
