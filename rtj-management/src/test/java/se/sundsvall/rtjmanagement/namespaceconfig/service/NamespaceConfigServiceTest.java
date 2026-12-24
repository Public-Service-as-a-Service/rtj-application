package se.sundsvall.rtjmanagement.namespaceconfig.service;

import java.util.Optional;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import se.sundsvall.dept44.problem.ThrowableProblem;
import se.sundsvall.rtjmanagement.namespaceconfig.api.model.NamespaceConfig;
import se.sundsvall.rtjmanagement.namespaceconfig.integration.db.NamespaceConfigRepository;
import se.sundsvall.rtjmanagement.namespaceconfig.integration.db.model.NamespaceConfigEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@ExtendWith(MockitoExtension.class)
class NamespaceConfigServiceTest {

	@Mock
	private NamespaceConfigRepository repository;

	@InjectMocks
	private NamespaceConfigService service;

	@Test
	void create() {
		when(repository.save(NamespaceConfigEntity.create().withNamespace("NS").withMunicipalityId("2281").withDisplayName("Namn").withShortCode("N"))).thenReturn(NamespaceConfigEntity.create().withId(7L));

		assertThat(service.create("2281", "NS", NamespaceConfig.create().withDisplayName("Namn").withShortCode("N"))).isEqualTo(7L);
	}

	@Test
	void createDuplicate() {
		when(repository.existsByNamespaceAndMunicipalityId("NS", "2281")).thenReturn(true);

		assertThatThrownBy(() -> service.create("2281", "NS", NamespaceConfig.create()))
			.isInstanceOfSatisfying(ThrowableProblem.class, problem -> assertThat(problem.getStatus()).isEqualTo(CONFLICT))
			.hasMessageContaining("A namespace config already exists for namespace 'NS'");
		verify(repository, never()).save(any());
	}

	@Test
	void readAndUpdate() {
		final var entity = NamespaceConfigEntity.create().withId(7L).withDisplayName("Namn").withShortCode("N");
		when(repository.findByNamespaceAndMunicipalityId("NS", "2281")).thenReturn(Optional.of(entity));

		assertThat(service.read("2281", "NS")).isEqualTo(NamespaceConfig.create().withId(7L).withDisplayName("Namn").withShortCode("N"));

		service.update("2281", "NS", NamespaceConfig.create().withShortCode("NY"));
		assertThat(entity).isEqualTo(NamespaceConfigEntity.create().withId(7L).withDisplayName("Namn").withShortCode("NY"));
		verify(repository).save(entity);
	}

	@Test
	void delete() {
		when(repository.existsByNamespaceAndMunicipalityId("NS", "2281")).thenReturn(true);

		service.delete("2281", "NS");

		verify(repository).deleteByNamespaceAndMunicipalityId("NS", "2281");
	}

	@Test
	void missing() {
		assertNotFound(() -> service.read("2281", "NS"), "No namespace config found for namespace 'NS'");
		assertNotFound(() -> service.delete("2281", "NS"), "No namespace config found for namespace 'NS'");
		verify(repository, never()).deleteByNamespaceAndMunicipalityId(any(), any());
	}

	private static void assertNotFound(final ThrowingCallable call, final String message) {
		assertThatThrownBy(call).isInstanceOfSatisfying(ThrowableProblem.class, problem -> assertThat(problem.getStatus()).isEqualTo(NOT_FOUND)).hasMessageContaining(message);
	}
}
