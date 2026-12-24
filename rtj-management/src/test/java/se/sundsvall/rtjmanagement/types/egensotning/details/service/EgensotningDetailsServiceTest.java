package se.sundsvall.rtjmanagement.types.egensotning.details.service;

import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import se.sundsvall.rtjmanagement.attachments.integration.db.AttachmentRepository;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.types.egensotning.details.api.model.EgensotningDetails;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.EgensotningDetailsRepository;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.model.EgensotningDetailsEntity;
import se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.integration.db.SotningsobjektRepository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.ERRAND_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.FASTIGHET;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.MUNICIPALITY_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.NAMESPACE;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.PERSONNUMMER;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.assertProblem;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.errand;

@ExtendWith(MockitoExtension.class)
class EgensotningDetailsServiceTest {

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private EgensotningDetailsRepository repository;

	@Mock
	private AttachmentRepository attachmentRepository;

	@Mock
	private SotningsobjektRepository sotningsobjektRepository;

	@InjectMocks
	private EgensotningDetailsService service;

	@Test
	void upsertCreatesDetailsTheFirstTime() {
		errandWithStatus("REGISTERED");
		when(repository.findByErrandId(ERRAND_ID)).thenReturn(Optional.empty());

		service.upsert(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, EgensotningDetails.create().withPersonnummer(PERSONNUMMER).withFastighetsbeteckning(FASTIGHET));

		verify(repository).save(details());
	}

	@Test
	void upsertUpdatesExistingRow() {
		final var existing = details().withLastOutcome("NEEDS_MANUAL_REVIEW");
		errandWithStatus("UNDER_MANUAL_REVIEW");
		when(repository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(existing));

		service.upsert(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, EgensotningDetails.create().withMotivering("Redigerad"));

		verify(repository).save(details().withLastOutcome("NEEDS_MANUAL_REVIEW").withMotivering("Redigerad"));
	}

	@Test
	void readListsEverythingThatIsMissing() {
		errandWithStatus("DECIDED");
		when(repository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(details()));

		final var result = service.read(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID);

		assertThat(result.getFastighetsbeteckning()).isEqualTo(FASTIGHET);
		assertThat(result.getSupplementNeeds()).containsExactly("MISSING_BRANDSKYDDSKONTROLL", "MISSING_UTBILDNINGSINTYG", "MISSING_SOTNINGSOBJEKT");
	}

	@Test
	void readListsOnlyWhatIsMissing() {
		errandWithStatus("REGISTERED");
		when(repository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(details()));
		when(attachmentRepository.existsByErrandIdAndCategory(ERRAND_ID, "BRANDSKYDDSKONTROLL")).thenReturn(true);
		when(attachmentRepository.existsByErrandIdAndCategory(ERRAND_ID, "UTBILDNINGSINTYG")).thenReturn(false);
		when(sotningsobjektRepository.existsByErrandId(ERRAND_ID)).thenReturn(true);

		assertThat(service.read(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID).getSupplementNeeds()).isEqualTo(List.of("MISSING_UTBILDNINGSINTYG"));
	}

	@Test
	void readCompleteApplicationHasEmptyList() {
		errandWithStatus("REGISTERED");
		when(repository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(details()));
		when(attachmentRepository.existsByErrandIdAndCategory(ERRAND_ID, "BRANDSKYDDSKONTROLL")).thenReturn(true);
		when(attachmentRepository.existsByErrandIdAndCategory(ERRAND_ID, "UTBILDNINGSINTYG")).thenReturn(true);
		when(sotningsobjektRepository.existsByErrandId(ERRAND_ID)).thenReturn(true);

		assertThat(service.read(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID).getSupplementNeeds()).isNotNull().isEmpty();
	}

	@Test
	void readWithoutDetails() {
		errandWithStatus("REGISTERED");
		when(repository.findByErrandId(ERRAND_ID)).thenReturn(Optional.empty());

		assertProblem(() -> service.read(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID), NOT_FOUND, "details", ERRAND_ID);
	}

	@Test
	void delete() {
		errandWithStatus("REGISTERED");

		service.delete(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID);

		verify(repository).deleteByErrandId(ERRAND_ID);
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"DECIDED", "REJECTED", "REVOKED"
	})
	void decidedErrandCannotBeChanged(final String status) {
		errandWithStatus(status);

		assertProblem(() -> service.upsert(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, EgensotningDetails.create()), CONFLICT, status);
		assertProblem(() -> service.delete(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID), CONFLICT, status);
		verifyNoInteractions(repository);
	}

	@Test
	void missingErrand() {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, NAMESPACE, MUNICIPALITY_ID)).thenReturn(Optional.empty());

		assertProblem(() -> service.read(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID), NOT_FOUND, ERRAND_ID, NAMESPACE, MUNICIPALITY_ID);
		verifyNoInteractions(repository);
	}

	@Test
	void wrongErrandType() {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, NAMESPACE, MUNICIPALITY_ID)).thenReturn(Optional.of(errand("REGISTERED").withTypeSlug("ANNAN_TYP")));

		assertProblem(() -> service.upsert(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, EgensotningDetails.create()), BAD_REQUEST, "ANNAN_TYP", "EGENSOTNING");
		verifyNoInteractions(repository);
	}

	private void errandWithStatus(final String status) {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, NAMESPACE, MUNICIPALITY_ID)).thenReturn(Optional.of(errand(status)));
	}

	private static EgensotningDetailsEntity details() {
		return EgensotningDetailsEntity.create().withErrandId(ERRAND_ID).withPersonnummer(PERSONNUMMER).withFastighetsbeteckning(FASTIGHET);
	}
}
