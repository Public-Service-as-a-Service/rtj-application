package se.sundsvall.rtjmanagement.types.egensotning.details.service;

import generated.se.sundsvall.citizen.CitizenAddress;
import generated.se.sundsvall.citizen.CitizenExtended;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import se.sundsvall.dept44.exception.ClientProblem;
import se.sundsvall.dept44.exception.ServerProblem;
import se.sundsvall.rtjmanagement.attachments.integration.db.AttachmentRepository;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.types.egensotning.details.api.model.EgensotningVerificationResult;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.citizen.CitizenClient;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.EgensotningDetailsRepository;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.model.EgensotningDetailsEntity;
import se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.integration.db.SotningsobjektRepository;
import se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.integration.db.model.SotningsobjektEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.CALLS_REAL_METHODS;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.BAD_GATEWAY;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.MEDELPAD;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.ERRAND_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.FASTIGHET;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.MUNICIPALITY_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.NAMESPACE;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.PERSONNUMMER;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.assertProblem;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.errand;

/** Utgår från en komplett ansökan som godkänns automatiskt; varje test ändrar en förutsättning. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class EgensotningVerificationServiceTest {

	private static final String PERSON_ID = "person-1";
	private static final LocalDate TODAY = LocalDate.of(2026, 12, 31);

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private EgensotningDetailsRepository detailsRepository;

	@Mock
	private AttachmentRepository attachmentRepository;

	@Mock
	private SotningsobjektRepository sotningsobjektRepository;

	@Mock
	private CitizenClient citizenClient;

	private EgensotningDetailsEntity details;

	@BeforeEach
	void completeApplication() {
		details = EgensotningDetailsEntity.create().withErrandId(ERRAND_ID).withPersonnummer(PERSONNUMMER).withFastighetsbeteckning(FASTIGHET);
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, NAMESPACE, MUNICIPALITY_ID)).thenReturn(Optional.of(errand("REGISTERED")));
		when(detailsRepository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(details));
		when(attachmentRepository.existsByErrandIdAndCategory(ERRAND_ID, "BRANDSKYDDSKONTROLL")).thenReturn(true);
		when(attachmentRepository.existsByErrandIdAndCategory(ERRAND_ID, "UTBILDNINGSINTYG")).thenReturn(true);
		when(sotningsobjektRepository.findByErrandIdOrderByTypAscFabrikatAsc(ERRAND_ID)).thenReturn(List.of(SotningsobjektEntity.create().withTyp("Kamin")));
		when(citizenClient.getGuid(MUNICIPALITY_ID, PERSONNUMMER)).thenReturn(PERSON_ID);
		citizenLivesAt(FASTIGHET);
	}

	@Test
	void completeApplicationIsApprovedAndSaved() {
		details.setManualReviewReason("NOT_REGISTERED");

		final var result = verifyErrand();

		assertThat(result).usingRecursiveComparison().ignoringFields("decisionDescription").isEqualTo(EgensotningVerificationResult.create()
			.withOutcome("AUTO_APPROVE").withBilagaPresent(true).withRegisteredAtProperty(true).withReapplicationOk(true));
		assertThat(result.getDecisionDescription()).contains("godkänd", FASTIGHET, "Kamin");
		verify(detailsRepository).save(details);
		assertThat(details.getLastOutcome()).isEqualTo("AUTO_APPROVE");
		assertThat(details.getManualReviewReason()).isNull();
		assertThat(details.getBilagaPresent()).isTrue();
		assertThat(details.getRegisteredAtProperty()).isTrue();
		assertThat(details.getReapplicationOk()).isTrue();
		assertThat(details.getLastVerifiedAt()).isNotNull();
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"BRANDSKYDDSKONTROLL", "UTBILDNINGSINTYG"
	})
	void missingAttachmentNeedsSupplement(final String missing) {
		when(attachmentRepository.existsByErrandIdAndCategory(ERRAND_ID, missing)).thenReturn(false);

		final var result = verifyErrand();

		assertThat(result.getOutcome()).isEqualTo("NEEDS_SUPPLEMENT");
		assertThat(result.getBilagaPresent()).isFalse();
		assertThat(result.getManualReviewReason()).isNull();
		assertThat(details.getBilagaPresent()).isFalse();
	}

	@Test
	void missingSotningsobjektNeedsSupplement() {
		when(sotningsobjektRepository.findByErrandIdOrderByTypAscFabrikatAsc(ERRAND_ID)).thenReturn(List.of());

		final var result = verifyErrand();

		assertThat(result.getOutcome()).isEqualTo("NEEDS_SUPPLEMENT");
		assertThat(result.getBilagaPresent()).isTrue();
	}

	@Test
	void missingDetailsNeedsSupplement() {
		when(detailsRepository.findByErrandId(ERRAND_ID)).thenReturn(Optional.empty());

		assertThat(verifyErrand()).isEqualTo(EgensotningVerificationResult.create()
			.withOutcome("NEEDS_SUPPLEMENT").withBilagaPresent(true).withRegisteredAtProperty(false).withReapplicationOk(true));
		verify(detailsRepository, never()).save(any());
		verifyNoInteractions(citizenClient);
	}

	@ParameterizedTest
	@CsvSource(nullValues = "NULL", value = {
		"true,OWNER_NOT_REGISTERED", "false,NOT_REGISTERED", "NULL,NOT_REGISTERED"
	})
	void applicantLivingElsewhereNeedsManualReview(final Boolean ownsProperty, final String reason) {
		details.setOwnsProperty(ownsProperty);
		citizenLivesAt("Sundsvall Annanstans 9:9");
		// Manuell granskning går före komplettering.
		when(attachmentRepository.existsByErrandIdAndCategory(ERRAND_ID, "UTBILDNINGSINTYG")).thenReturn(false);

		assertManualReview(verifyErrand(), reason);
		assertThat(details.getRegisteredAtProperty()).isFalse();
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = " ")
	void missingPersonnummerNeedsManualReview(final String personnummer) {
		details.setPersonnummer(personnummer);

		assertManualReview(verifyErrand(), "NOT_REGISTERED");
		verifyNoInteractions(citizenClient);
		verify(detailsRepository, never()).findByPersonnummerAndErrandIdNot(any(), any());
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = " ")
	void unknownPersonNeedsManualReview(final String personId) {
		when(citizenClient.getGuid(MUNICIPALITY_ID, PERSONNUMMER)).thenReturn(personId);

		assertManualReview(verifyErrand(), "NOT_REGISTERED");
	}

	@Test
	void rejectedCitizenLookupNeedsManualReview() {
		when(citizenClient.getGuid(MUNICIPALITY_ID, PERSONNUMMER)).thenThrow(new ClientProblem(BAD_REQUEST, "ogiltigt personnummer"));

		assertManualReview(verifyErrand(), "NOT_REGISTERED");
	}

	@Test
	void citizenOutageIsPropagatedSoThatTheProcessRetries() {
		when(citizenClient.getGuid(MUNICIPALITY_ID, PERSONNUMMER)).thenThrow(new ServerProblem(BAD_GATEWAY, "nere"));

		assertProblem(this::verifyErrand, BAD_GATEWAY, "nere");
		verify(detailsRepository, never()).save(any());
	}

	@ParameterizedTest
	@CsvSource({
		"REJECTED,REAPPLICATION_REJECTED", "REVOKED,REAPPLICATION_REVOKED", "REGISTERED,REAPPLICATION_ONGOING", "ONGOING,REAPPLICATION_ONGOING", "DECIDED,ACTIVE_PERMIT_EXISTS"
	})
	void previousApplicationNeedsManualReview(final String status, final String reason) {
		priors(prior("tidigare-1", status));

		final var result = verifyErrand();

		assertManualReview(result, reason);
		assertThat(result.getReapplicationOk()).isFalse();
		assertThat(result.getRegisteredAtProperty()).isTrue();
		assertThat(details.getReapplicationOk()).isFalse();
	}

	@Test
	void mostImportantReasonWins() {
		priors(prior("tidigare-1", "REGISTERED"), prior("tidigare-2", "REVOKED"));
		assertManualReview(verifyErrand(), "REAPPLICATION_REVOKED");

		priors(prior("tidigare-1", "REGISTERED"), prior("tidigare-2", "REJECTED"));
		assertManualReview(verifyErrand(), "REAPPLICATION_REJECTED");

		priors(prior("tidigare-1", "REGISTERED"), prior("tidigare-2", "REJECTED"), prior("tidigare-3", "DECIDED"));
		assertManualReview(verifyErrand(), "ACTIVE_PERMIT_EXISTS");

		citizenLivesAt("Sundsvall Annanstans 9:9");
		assertManualReview(verifyErrand(), "NOT_REGISTERED");
	}

	@ParameterizedTest
	@CsvSource(nullValues = "NULL", value = {
		"NULL,NEEDS_MANUAL_REVIEW", "2026-12-31,NEEDS_MANUAL_REVIEW", "2027-01-01,NEEDS_MANUAL_REVIEW", "2026-12-30,AUTO_APPROVE"
	})
	void previousPermitBlocksOnlyWhileItIsValid(final LocalDate validUntil, final String outcome) {
		priors(prior("tidigare-1", "DECIDED").withValidUntil(validUntil).withFastighetsbeteckning(" SUNDSVALL TESTBYN 1:23 "));

		try (final var clock = mockStatic(LocalDate.class, CALLS_REAL_METHODS)) {
			clock.when(LocalDate::now).thenReturn(TODAY);

			assertThat(verifyErrand().getOutcome()).isEqualTo(outcome);
		}
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = "Sundsvall Annanstans 9:9")
	void permitForAnotherPropertyDoesNotBlock(final String fastighet) {
		priors(prior("tidigare-1", "DECIDED").withFastighetsbeteckning(fastighet));

		assertThat(verifyErrand().getOutcome()).isEqualTo("AUTO_APPROVE");
	}

	@Test
	void previousDetailsWithoutErrandDoNotBlock() {
		priors(EgensotningDetailsEntity.create().withErrandId("borttaget"));

		assertThat(verifyErrand().getOutcome()).isEqualTo("AUTO_APPROVE");
	}

	@Test
	void reapplicationCheckCanBeTurnedOff() {
		priors(prior("tidigare-1", "REJECTED"));

		assertThat(service(false).verify(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID).getOutcome()).isEqualTo("AUTO_APPROVE");
	}

	@Test
	void missingErrand() {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, NAMESPACE, MUNICIPALITY_ID)).thenReturn(Optional.empty());

		assertProblem(this::verifyErrand, NOT_FOUND, ERRAND_ID);
		verifyNoInteractions(detailsRepository, citizenClient);
	}

	@Test
	void wrongErrandType() {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, NAMESPACE, MUNICIPALITY_ID)).thenReturn(Optional.of(errand("REGISTERED").withTypeSlug("ANNAN_TYP")));

		assertProblem(this::verifyErrand, BAD_REQUEST, "ANNAN_TYP");
		verifyNoInteractions(detailsRepository, citizenClient);
	}

	private void assertManualReview(final EgensotningVerificationResult result, final String reason) {
		assertThat(result.getOutcome()).isEqualTo("NEEDS_MANUAL_REVIEW");
		assertThat(result.getManualReviewReason()).isEqualTo(reason);
		assertThat(details.getLastOutcome()).isEqualTo("NEEDS_MANUAL_REVIEW");
		assertThat(details.getManualReviewReason()).isEqualTo(reason);
	}

	private EgensotningVerificationResult verifyErrand() {
		return service(true).verify(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID);
	}

	private EgensotningVerificationService service(final boolean reapplicationCheck) {
		return new EgensotningVerificationService(errandRepository, detailsRepository, attachmentRepository, sotningsobjektRepository, citizenClient, MEDELPAD, reapplicationCheck);
	}

	private void citizenLivesAt(final String fastighet) {
		when(citizenClient.getCitizen(PERSON_ID)).thenReturn(new CitizenExtended().addAddressesItem(new CitizenAddress()
			.addressType("POPULATION_REGISTRATION_ADDRESS").municipality(MUNICIPALITY_ID).realEstateDescription(fastighet)));
	}

	private void priors(final EgensotningDetailsEntity... priors) {
		when(detailsRepository.findByPersonnummerAndErrandIdNot(PERSONNUMMER, ERRAND_ID)).thenReturn(List.of(priors));
	}

	private EgensotningDetailsEntity prior(final String errandId, final String status) {
		when(errandRepository.findById(errandId)).thenReturn(Optional.of(errand(status).withId(errandId)));
		return EgensotningDetailsEntity.create().withErrandId(errandId).withFastighetsbeteckning(FASTIGHET);
	}
}
