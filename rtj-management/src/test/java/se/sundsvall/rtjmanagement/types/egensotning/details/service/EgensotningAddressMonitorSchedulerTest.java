package se.sundsvall.rtjmanagement.types.egensotning.details.service;

import generated.se.sundsvall.citizen.CitizenAddress;
import generated.se.sundsvall.citizen.CitizenExtended;
import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.citizen.CitizenClient;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.EgensotningDetailsRepository;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.model.EgensotningDetailsEntity;

import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.ERRAND_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.FASTIGHET;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.MUNICIPALITY_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.NAMESPACE;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.PERSONNUMMER;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.errand;

@ExtendWith(MockitoExtension.class)
class EgensotningAddressMonitorSchedulerTest {

	private static final String PERSON_ID = "person-1";
	private static final String OTHER_ERRAND_ID = "errand-2";

	@Mock
	private EgensotningDetailsRepository detailsRepository;

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private CitizenClient citizenClient;

	@Mock
	private EgensotningRevocationService revocationService;

	@InjectMocks
	private EgensotningAddressMonitorScheduler scheduler;

	@Test
	void revokesWhenApplicantHasMoved() {
		decidedErrand(details());
		citizenLivesAt("Sundsvall Annanstans 9:9");

		scheduler.monitorAddressChanges();

		verify(revocationService).revoke(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, "ADDRESS_CHANGED");
	}

	@Test
	void keepsDecisionWhenApplicantStillLivesThere() {
		decidedErrand(details());
		citizenLivesAt(FASTIGHET);

		scheduler.monitorAddressChanges();

		verifyNoInteractions(revocationService);
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"REVOKED", "REJECTED", "UNDER_MANUAL_REVIEW"
	})
	void onlyDecidedErrandsAreMonitored(final String status) {
		when(detailsRepository.findByValidFromIsNotNull()).thenReturn(List.of(details()));
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.of(errand(status)));

		scheduler.monitorAddressChanges();

		verifyNoInteractions(citizenClient, revocationService);
	}

	@Test
	void missingErrandIsSkipped() {
		when(detailsRepository.findByValidFromIsNotNull()).thenReturn(List.of(details()));
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.empty());

		scheduler.monitorAddressChanges();

		verifyNoInteractions(citizenClient, revocationService);
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = " ")
	void keepsDecisionWithoutPersonnummer(final String personnummer) {
		decidedErrand(details().withPersonnummer(personnummer));

		scheduler.monitorAddressChanges();

		verifyNoInteractions(citizenClient, revocationService);
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = " ")
	void keepsDecisionWhenPersonIsUnknown(final String personId) {
		decidedErrand(details());
		when(citizenClient.getGuid(MUNICIPALITY_ID, PERSONNUMMER)).thenReturn(personId);

		scheduler.monitorAddressChanges();

		verifyNoInteractions(revocationService);
	}

	@Test
	void keepsDecisionWhenPersonLookupFails() {
		decidedErrand(details());
		when(citizenClient.getGuid(MUNICIPALITY_ID, PERSONNUMMER)).thenThrow(new IllegalStateException("nere"));

		scheduler.monitorAddressChanges();

		verifyNoInteractions(revocationService);
	}

	@Test
	void keepsDecisionWhenAddressLookupFails() {
		decidedErrand(details());
		when(citizenClient.getGuid(MUNICIPALITY_ID, PERSONNUMMER)).thenReturn(PERSON_ID);
		when(citizenClient.getCitizen(PERSON_ID)).thenThrow(new IllegalStateException("nere"));

		scheduler.monitorAddressChanges();

		verifyNoInteractions(revocationService);
	}

	// Uppgifter som saknas är inte en bekräftad flytt.
	@ParameterizedTest
	@NullSource
	@MethodSource("citizensWithIncompleteData")
	void keepsDecisionWhenRegistryDataIsIncomplete(final CitizenExtended citizen) {
		decidedErrand(details());
		when(citizenClient.getGuid(MUNICIPALITY_ID, PERSONNUMMER)).thenReturn(PERSON_ID);
		when(citizenClient.getCitizen(PERSON_ID)).thenReturn(citizen);

		scheduler.monitorAddressChanges();

		verifyNoInteractions(revocationService);
	}

	static Stream<CitizenExtended> citizensWithIncompleteData() {
		return Stream.of(
			new CitizenExtended(),
			new CitizenExtended().addAddressesItem(new CitizenAddress().addressType("POPULATION_REGISTRATION_ADDRESS").municipality(MUNICIPALITY_ID)));
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = " ")
	void keepsDecisionWithoutProperty(final String fastighet) {
		decidedErrand(details().withFastighetsbeteckning(fastighet));
		citizenLivesAt("Sundsvall Annanstans 9:9");

		scheduler.monitorAddressChanges();

		verifyNoInteractions(revocationService);
	}

	@Test
	void oneFailureDoesNotStopTheRest() {
		decidedErrand(details(), details().withErrandId(OTHER_ERRAND_ID));
		when(errandRepository.findById(OTHER_ERRAND_ID)).thenReturn(Optional.of(errand("DECIDED").withId(OTHER_ERRAND_ID)));
		citizenLivesAt("Sundsvall Annanstans 9:9");
		doThrow(new IllegalStateException("fel")).when(revocationService).revoke(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, "ADDRESS_CHANGED");

		scheduler.monitorAddressChanges();

		verify(revocationService).revoke(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, "ADDRESS_CHANGED");
		verify(revocationService).revoke(MUNICIPALITY_ID, NAMESPACE, OTHER_ERRAND_ID, "ADDRESS_CHANGED");
		verifyNoMoreInteractions(revocationService);
	}

	private void decidedErrand(final EgensotningDetailsEntity... details) {
		when(detailsRepository.findByValidFromIsNotNull()).thenReturn(List.of(details));
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.of(errand("DECIDED")));
	}

	private void citizenLivesAt(final String fastighet) {
		when(citizenClient.getGuid(MUNICIPALITY_ID, PERSONNUMMER)).thenReturn(PERSON_ID);
		when(citizenClient.getCitizen(PERSON_ID)).thenReturn(new CitizenExtended().addAddressesItem(new CitizenAddress()
			.addressType("POPULATION_REGISTRATION_ADDRESS").municipality(MUNICIPALITY_ID).realEstateDescription(fastighet)));
	}

	private static EgensotningDetailsEntity details() {
		return EgensotningDetailsEntity.create().withErrandId(ERRAND_ID).withPersonnummer(PERSONNUMMER).withFastighetsbeteckning(FASTIGHET);
	}
}
