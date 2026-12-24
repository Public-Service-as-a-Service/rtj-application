package se.sundsvall.rtjmanagement.types.egensotning.details.service;

import generated.se.sundsvall.citizen.CitizenAddress;
import generated.se.sundsvall.citizen.CitizenExtended;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.params.provider.Arguments.arguments;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.FASTIGHET;

class EgensotningCheckUtilTest {

	private static final String FOLKBOKFORING = "POPULATION_REGISTRATION_ADDRESS";

	@ParameterizedTest
	@CsvSource(nullValues = "NULL", value = {
		"POPULATION_REGISTRATION_ADDRESS,2281,Sundsvall Testbyn 1:23,true",
		"population_registration_address,2281,' SUNDSVALL TESTBYN 1:23 ',true",
		"SPECIAL_ADDRESS,2281,Sundsvall Testbyn 1:23,false",
		"NULL,2281,Sundsvall Testbyn 1:23,false",
		"POPULATION_REGISTRATION_ADDRESS,2262,Sundsvall Testbyn 1:23,false",
		"POPULATION_REGISTRATION_ADDRESS,NULL,Sundsvall Testbyn 1:23,false",
		"POPULATION_REGISTRATION_ADDRESS,2281,Sundsvall Testbyn 1:2,false",
		"POPULATION_REGISTRATION_ADDRESS,2281,NULL,false"
	})
	void matchesTypeMunicipalityAndProperty(final String type, final String municipality, final String fastighet, final boolean expected) {
		final var citizen = new CitizenExtended().addAddressesItem(address(type, municipality, fastighet));

		assertThat(EgensotningCheckUtil.isRegisteredAtProperty(citizen, "2281", "  " + FASTIGHET + " ")).isEqualTo(expected);
	}

	@Test
	void partialMatchesOnDifferentAddressesAreNotCombined() {
		final var citizen = new CitizenExtended()
			.addAddressesItem(address(FOLKBOKFORING, "2281", "Sundsvall Annanstans 9:9"))
			.addAddressesItem(address("SPECIAL_ADDRESS", "2281", FASTIGHET));

		assertThat(EgensotningCheckUtil.isRegisteredAtProperty(citizen, "2281", FASTIGHET)).isFalse();
	}

	@ParameterizedTest
	@MethodSource("incompleteInput")
	void incompleteInputIsNotRegistered(final CitizenExtended citizen, final String municipalityId, final String fastighet) {
		assertThat(EgensotningCheckUtil.isRegisteredAtProperty(citizen, municipalityId, fastighet)).isFalse();
	}

	@ParameterizedTest
	@CsvSource(nullValues = "NULL", value = {
		"POPULATION_REGISTRATION_ADDRESS,2281,Sundsvall Annanstans 9:9,true",
		"POPULATION_REGISTRATION_ADDRESS,2262,Sundsvall Testbyn 1:23,true",
		"POPULATION_REGISTRATION_ADDRESS,2262,NULL,true",
		"POPULATION_REGISTRATION_ADDRESS,2281,' SUNDSVALL TESTBYN 1:23 ',false",
		"POPULATION_REGISTRATION_ADDRESS,2281,NULL,false",
		"POPULATION_REGISTRATION_ADDRESS,NULL,Sundsvall Annanstans 9:9,false",
		"SPECIAL_ADDRESS,2281,Sundsvall Annanstans 9:9,false",
		"NULL,2281,Sundsvall Annanstans 9:9,false"
	})
	void moveIsConfirmedOnlyByAnotherCompleteRegistrationAddress(final String type, final String municipality, final String fastighet, final boolean expected) {
		final var citizen = new CitizenExtended().addAddressesItem(address(type, municipality, fastighet));

		assertThat(EgensotningCheckUtil.isConfirmedNotRegisteredAtProperty(citizen, "2281", "  " + FASTIGHET + " ")).isEqualTo(expected);
	}

	@Test
	void moveIsNotConfirmedWhenOneRegistrationAddressIsUnclear() {
		final var citizen = new CitizenExtended()
			.addAddressesItem(address(FOLKBOKFORING, "2281", "Sundsvall Annanstans 9:9"))
			.addAddressesItem(address(FOLKBOKFORING, "2281", null));

		assertThat(EgensotningCheckUtil.isConfirmedNotRegisteredAtProperty(citizen, "2281", FASTIGHET)).isFalse();
	}

	@ParameterizedTest
	@MethodSource("incompleteInput")
	void moveIsNotConfirmedByIncompleteInput(final CitizenExtended citizen, final String municipalityId, final String fastighet) {
		assertThat(EgensotningCheckUtil.isConfirmedNotRegisteredAtProperty(citizen, municipalityId, fastighet)).isFalse();
	}

	static Stream<Arguments> incompleteInput() {
		final var citizen = new CitizenExtended().addAddressesItem(address(FOLKBOKFORING, "2281", FASTIGHET));
		return Stream.of(
			arguments(null, "2281", FASTIGHET),
			arguments(citizen, null, FASTIGHET),
			arguments(citizen, "2281", null),
			arguments(citizen, "2281", " "),
			arguments(new CitizenExtended().addresses(null), "2281", FASTIGHET));
	}

	private static CitizenAddress address(final String type, final String municipality, final String fastighet) {
		return new CitizenAddress().addressType(type).municipality(municipality).realEstateDescription(fastighet);
	}
}
