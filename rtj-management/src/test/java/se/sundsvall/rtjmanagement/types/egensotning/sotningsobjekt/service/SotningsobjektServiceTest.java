package se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.service;

import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.api.model.Sotningsobjekt;
import se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.integration.db.SotningsobjektRepository;
import se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.integration.db.model.SotningsobjektEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.ERRAND_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.MUNICIPALITY_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.NAMESPACE;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.assertProblem;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.errand;

@ExtendWith(MockitoExtension.class)
class SotningsobjektServiceTest {

	private static final String OBJEKT_ID = "objekt-1";

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private SotningsobjektRepository repository;

	@InjectMocks
	private SotningsobjektService service;

	@Test
	void create() {
		errandWithStatus("AWAITING_SUPPLEMENTATION");
		when(repository.save(SotningsobjektEntity.create().withErrandId(ERRAND_ID).withTyp("Kamin"))).thenReturn(SotningsobjektEntity.create().withId(OBJEKT_ID));

		assertThat(service.create(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, Sotningsobjekt.create().withTyp("Kamin"))).isEqualTo(OBJEKT_ID);
	}

	@Test
	void read() {
		errandWithStatus("DECIDED");
		when(repository.findByErrandIdAndId(ERRAND_ID, OBJEKT_ID)).thenReturn(Optional.of(objekt()));

		assertThat(service.read(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, OBJEKT_ID)).isEqualTo(Sotningsobjekt.create().withId(OBJEKT_ID).withTyp("Kamin"));
	}

	@Test
	void readAll() {
		errandWithStatus("DECIDED");
		when(repository.findByErrandIdOrderByTypAscFabrikatAsc(ERRAND_ID)).thenReturn(List.of(objekt()));

		assertThat(service.readAll(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID)).containsExactly(Sotningsobjekt.create().withId(OBJEKT_ID).withTyp("Kamin"));
	}

	@Test
	void updateChangesOnlySuppliedFields() {
		errandWithStatus("REGISTERED");
		when(repository.findByErrandIdAndId(ERRAND_ID, OBJEKT_ID)).thenReturn(Optional.of(objekt()));

		service.update(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, OBJEKT_ID, Sotningsobjekt.create().withFabrikat("CTC"));

		verify(repository).save(objekt().withFabrikat("CTC"));
	}

	@Test
	void delete() {
		errandWithStatus("REGISTERED");
		when(repository.findByErrandIdAndId(ERRAND_ID, OBJEKT_ID)).thenReturn(Optional.of(objekt()));

		service.delete(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, OBJEKT_ID);

		verify(repository).delete(objekt());
	}

	@Test
	void missingObjekt() {
		errandWithStatus("REGISTERED");
		when(repository.findByErrandIdAndId(ERRAND_ID, OBJEKT_ID)).thenReturn(Optional.empty());

		assertProblem(() -> service.read(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, OBJEKT_ID), NOT_FOUND, OBJEKT_ID, ERRAND_ID);
		assertProblem(() -> service.update(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, OBJEKT_ID, Sotningsobjekt.create()), NOT_FOUND, OBJEKT_ID);
		assertProblem(() -> service.delete(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, OBJEKT_ID), NOT_FOUND, OBJEKT_ID);
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"DECIDED", "REJECTED", "REVOKED"
	})
	void decidedErrandCannotBeChanged(final String status) {
		errandWithStatus(status);

		assertProblem(() -> service.create(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, Sotningsobjekt.create()), CONFLICT, status);
		assertProblem(() -> service.update(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, OBJEKT_ID, Sotningsobjekt.create()), CONFLICT, status);
		assertProblem(() -> service.delete(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, OBJEKT_ID), CONFLICT, status);
		verifyNoInteractions(repository);
	}

	@Test
	void missingErrand() {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, NAMESPACE, MUNICIPALITY_ID)).thenReturn(Optional.empty());

		assertProblem(() -> service.readAll(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID), NOT_FOUND, ERRAND_ID, NAMESPACE, MUNICIPALITY_ID);
		verifyNoInteractions(repository);
	}

	@Test
	void wrongErrandType() {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, NAMESPACE, MUNICIPALITY_ID)).thenReturn(Optional.of(errand("REGISTERED").withTypeSlug("ANNAN_TYP")));

		assertProblem(() -> service.create(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, Sotningsobjekt.create()), BAD_REQUEST, "ANNAN_TYP", "EGENSOTNING");
		verifyNoInteractions(repository);
	}

	private void errandWithStatus(final String status) {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, NAMESPACE, MUNICIPALITY_ID)).thenReturn(Optional.of(errand(status)));
	}

	private static SotningsobjektEntity objekt() {
		return SotningsobjektEntity.create().withId(OBJEKT_ID).withErrandId(ERRAND_ID).withTyp("Kamin");
	}
}
