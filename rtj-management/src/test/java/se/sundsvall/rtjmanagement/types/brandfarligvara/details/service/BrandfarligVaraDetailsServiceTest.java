package se.sundsvall.rtjmanagement.types.brandfarligvara.details.service;

import java.util.Optional;
import java.util.stream.Stream;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import se.sundsvall.dept44.problem.ThrowableProblem;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.core.integration.db.model.ErrandEntity;
import se.sundsvall.rtjmanagement.types.brandfarligvara.details.api.model.BrandfarligVaraDetails;
import se.sundsvall.rtjmanagement.types.brandfarligvara.details.integration.db.BrandfarligVaraDetailsRepository;
import se.sundsvall.rtjmanagement.types.brandfarligvara.details.integration.db.model.BrandfarligVaraDetailsEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.same;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@ExtendWith(MockitoExtension.class)
class BrandfarligVaraDetailsServiceTest {

	private static final String MUNICIPALITY_ID = "2281";
	private static final String NAMESPACE = "BRANDFARLIG_VARA";
	private static final String ERRAND_ID = "errand-1";

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private BrandfarligVaraDetailsRepository repository;

	@InjectMocks
	private BrandfarligVaraDetailsService service;

	@Test
	void upsertCreatesRowWhenMissing() {
		givenErrand("BRANDFARLIG_VARA");
		when(repository.findByErrandId(ERRAND_ID)).thenReturn(Optional.empty());

		service.upsert(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, BrandfarligVaraDetails.create().withVerksamhetstyp("RESTAURANT").withProxy(true));

		verify(repository).save(BrandfarligVaraDetailsEntity.create().withErrandId(ERRAND_ID).withVerksamhetstyp("RESTAURANT").withProxy(true));
	}

	@Test
	void upsertUpdatesExistingRow() {
		final var existing = BrandfarligVaraDetailsEntity.create().withId(7L).withErrandId(ERRAND_ID).withVerksamhetstyp("RESTAURANT").withProxy(true).withFastighetsbeteckning("Testby 1:23");
		givenErrand("BRANDFARLIG_VARA");
		when(repository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(existing));

		service.upsert(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, BrandfarligVaraDetails.create().withVerksamhetstyp("RETAIL").withFastighetsbeteckning("Testby 4:56"));

		// Samma rad ska sparas: tabellen får bara ha en rad per ärende.
		verify(repository).save(same(existing));
		assertThat(existing).isEqualTo(BrandfarligVaraDetailsEntity.create().withId(7L).withErrandId(ERRAND_ID).withVerksamhetstyp("RETAIL").withProxy(false).withFastighetsbeteckning("Testby 4:56"));
		verifyNoMoreInteractions(repository);
	}

	@Test
	void read() {
		givenErrand("BRANDFARLIG_VARA");
		when(repository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(BrandfarligVaraDetailsEntity.create().withErrandId(ERRAND_ID).withVerksamhetstyp("RESTAURANT")));

		assertThat(service.read(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID)).isEqualTo(BrandfarligVaraDetails.create().withVerksamhetstyp("RESTAURANT"));
	}

	@Test
	void readWhenDetailsAreMissing() {
		givenErrand("BRANDFARLIG_VARA");
		when(repository.findByErrandId(ERRAND_ID)).thenReturn(Optional.empty());

		assertProblem(() -> service.read(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID), NOT_FOUND, "No brandfarlig-vara details", ERRAND_ID);
	}

	@Test
	void delete() {
		givenErrand("BRANDFARLIG_VARA");

		service.delete(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID);

		verify(repository).deleteByErrandId(ERRAND_ID);
	}

	@Test
	void unknownErrandIsRejectedForAllOperations() {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, NAMESPACE, MUNICIPALITY_ID)).thenReturn(Optional.empty());

		operations().forEach(operation -> assertProblem(operation, NOT_FOUND, "No errand", ERRAND_ID, NAMESPACE, MUNICIPALITY_ID));

		verifyNoInteractions(repository);
	}

	@Test
	void errandOfOtherTypeIsRejectedForAllOperations() {
		givenErrand("EXPLOSIV_VARA");

		operations().forEach(operation -> assertProblem(operation, BAD_REQUEST, ERRAND_ID, "'EXPLOSIV_VARA'", "'BRANDFARLIG_VARA'"));

		verifyNoInteractions(repository);
	}

	private Stream<ThrowingCallable> operations() {
		return Stream.of(
			() -> service.upsert(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, BrandfarligVaraDetails.create()),
			() -> service.read(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID),
			() -> service.delete(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID));
	}

	private void givenErrand(final String typeSlug) {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, NAMESPACE, MUNICIPALITY_ID))
			.thenReturn(Optional.of(ErrandEntity.create().withId(ERRAND_ID).withTypeSlug(typeSlug)));
	}

	private static void assertProblem(final ThrowingCallable call, final HttpStatus status, final String... detailParts) {
		assertThatThrownBy(call).isInstanceOfSatisfying(ThrowableProblem.class, problem -> {
			assertThat(problem.getStatus()).isEqualTo(status);
			assertThat(problem.getDetail()).contains(detailParts);
		});
	}
}
