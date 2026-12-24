package se.sundsvall.rtjmanagement.metadata.service;

import java.util.List;
import java.util.Optional;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import se.sundsvall.dept44.problem.ThrowableProblem;
import se.sundsvall.rtjmanagement.metadata.api.model.Lookup;
import se.sundsvall.rtjmanagement.metadata.integration.db.LookupRepository;
import se.sundsvall.rtjmanagement.metadata.integration.db.model.LookupEntity;
import se.sundsvall.rtjmanagement.metadata.integration.db.model.LookupKind;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@ExtendWith(MockitoExtension.class)
class MetadataServiceTest {

	@Mock
	private LookupRepository repository;

	@InjectMocks
	private MetadataService service;

	@Test
	void create() {
		when(repository.save(LookupEntity.create().withKind(LookupKind.STATUS).withNamespace("NS").withMunicipalityId("2281").withName("NY").withDisplayName("Ny"))).thenAnswer(invocation -> invocation.getArgument(0));

		assertThat(service.create("2281", "NS", LookupKind.STATUS, Lookup.create().withName("NY").withDisplayName("Ny"))).isEqualTo("NY");
	}

	@Test
	void createDuplicate() {
		when(repository.existsByKindAndNamespaceAndMunicipalityIdAndName(LookupKind.CONTACT_REASON, "NS", "2281", "NY")).thenReturn(true);

		assertThatThrownBy(() -> service.create("2281", "NS", LookupKind.CONTACT_REASON, Lookup.create().withName("NY")))
			.isInstanceOfSatisfying(ThrowableProblem.class, problem -> assertThat(problem.getStatus()).isEqualTo(CONFLICT))
			.hasMessageContaining("A contact reason with name 'NY' already exists");
		verify(repository, never()).save(any());
	}

	@Test
	void readAndUpdate() {
		final var entity = LookupEntity.create().withName("NY").withDisplayName("Ny");
		when(repository.findByKindAndNamespaceAndMunicipalityIdAndName(LookupKind.STATUS, "NS", "2281", "NY")).thenReturn(Optional.of(entity));

		assertThat(service.read("2281", "NS", LookupKind.STATUS, "NY")).isEqualTo(Lookup.create().withName("NY").withDisplayName("Ny"));

		service.update("2281", "NS", LookupKind.STATUS, "NY", Lookup.create().withName("ANNAT").withDisplayName("Nytt"));
		assertThat(entity).isEqualTo(LookupEntity.create().withName("NY").withDisplayName("Nytt"));
		verify(repository).save(entity);
	}

	@Test
	void readAll() {
		when(repository.findAllByKindAndNamespaceAndMunicipalityId(LookupKind.ROLE, "NS", "2281")).thenReturn(List.of(LookupEntity.create().withName("BSK")));

		assertThat(service.readAll("2281", "NS", LookupKind.ROLE)).containsExactly(Lookup.create().withName("BSK"));
	}

	@Test
	void delete() {
		when(repository.existsByKindAndNamespaceAndMunicipalityIdAndName(LookupKind.STATUS, "NS", "2281", "NY")).thenReturn(true);

		service.delete("2281", "NS", LookupKind.STATUS, "NY");

		verify(repository).deleteByKindAndNamespaceAndMunicipalityIdAndName(LookupKind.STATUS, "NS", "2281", "NY");
	}

	@Test
	void missing() {
		final var message = "No status with name 'NY' found in namespace 'NS' for municipality id '2281'";

		assertNotFound(() -> service.read("2281", "NS", LookupKind.STATUS, "NY"), message);
		assertNotFound(() -> service.delete("2281", "NS", LookupKind.STATUS, "NY"), message);
		verify(repository, never()).deleteByKindAndNamespaceAndMunicipalityIdAndName(any(), any(), any(), any());
	}

	private static void assertNotFound(final ThrowingCallable call, final String message) {
		assertThatThrownBy(call).isInstanceOfSatisfying(ThrowableProblem.class, problem -> assertThat(problem.getStatus()).isEqualTo(NOT_FOUND)).hasMessageContaining(message);
	}
}
