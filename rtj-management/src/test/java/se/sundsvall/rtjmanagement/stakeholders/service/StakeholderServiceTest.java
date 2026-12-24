package se.sundsvall.rtjmanagement.stakeholders.service;

import java.util.List;
import java.util.Optional;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import se.sundsvall.dept44.problem.ThrowableProblem;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.core.integration.db.model.ErrandEntity;
import se.sundsvall.rtjmanagement.stakeholders.api.model.Stakeholder;
import se.sundsvall.rtjmanagement.stakeholders.integration.db.StakeholderRepository;
import se.sundsvall.rtjmanagement.stakeholders.integration.db.model.StakeholderEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@ExtendWith(MockitoExtension.class)
class StakeholderServiceTest {

	private static final String ERRAND_ID = "errand-1";

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private StakeholderRepository repository;

	@InjectMocks
	private StakeholderService service;

	@Test
	void create() {
		errandExists();
		when(repository.save(any())).thenAnswer(invocation -> invocation.<StakeholderEntity>getArgument(0).withId("id-1"));

		assertThat(service.create("2281", "NS", ERRAND_ID, Stakeholder.create().withRole("APPLICANT"))).isEqualTo("id-1");

		final var captor = ArgumentCaptor.forClass(StakeholderEntity.class);
		verify(repository).save(captor.capture());
		assertThat(captor.getValue().getErrandId()).isEqualTo(ERRAND_ID);
		assertThat(captor.getValue().getRole()).isEqualTo("APPLICANT");
	}

	@Test
	void updateChangesOnlyGivenValues() {
		final var entity = StakeholderEntity.create().withErrandId(ERRAND_ID).withFirstName("Anna").withCity("Timrå");
		errandExists();
		when(repository.findById("id-1")).thenReturn(Optional.of(entity));

		service.update("2281", "NS", ERRAND_ID, "id-1", Stakeholder.create().withCity("Sundsvall"));

		assertThat(entity.getFirstName()).isEqualTo("Anna");
		assertThat(entity.getCity()).isEqualTo("Sundsvall");
		verify(repository).save(entity);
	}

	@Test
	void stakeholderOnAnotherErrandIsNotFound() {
		errandExists();
		when(repository.findById("id-1")).thenReturn(Optional.of(StakeholderEntity.create().withErrandId("errand-2")));

		assertNotFound(() -> service.read("2281", "NS", ERRAND_ID, "id-1"), "No stakeholder with id 'id-1'");
	}

	@Test
	void readAndDelete() {
		final var entity = StakeholderEntity.create().withId("id-1").withErrandId(ERRAND_ID).withRole("BSK");
		errandExists();
		when(repository.findById("id-1")).thenReturn(Optional.of(entity));

		assertThat(service.read("2281", "NS", ERRAND_ID, "id-1")).isEqualTo(Stakeholder.create().withId("id-1").withRole("BSK").withContactChannels(List.of()));
		service.delete("2281", "NS", ERRAND_ID, "id-1");

		verify(repository).delete(entity);
	}

	@Test
	void readAll() {
		errandExists();
		when(repository.findByErrandId(ERRAND_ID)).thenReturn(List.of(StakeholderEntity.create().withId("id-1").withErrandId(ERRAND_ID).withRole("BSK")));

		assertThat(service.readAll("2281", "NS", ERRAND_ID)).containsExactly(Stakeholder.create().withId("id-1").withRole("BSK").withContactChannels(List.of()));
	}

	@Test
	void missing() {
		errandExists();

		assertNotFound(() -> service.read("2281", "NS", ERRAND_ID, "saknas"), "No stakeholder with id 'saknas'");
		assertNotFound(() -> service.delete("2281", "NS", ERRAND_ID, "saknas"), "No stakeholder with id 'saknas'");
		verify(repository, never()).delete(any());
	}

	@Test
	void errandMissing() {
		assertNotFound(() -> service.readAll("2281", "NS", ERRAND_ID), "No errand with id 'errand-1'");
		assertNotFound(() -> service.read("2281", "NS", ERRAND_ID, "id-1"), "No errand with id 'errand-1'");
		verifyNoInteractions(repository);
	}

	private static void assertNotFound(final ThrowingCallable call, final String message) {
		assertThatThrownBy(call).isInstanceOfSatisfying(ThrowableProblem.class, problem -> assertThat(problem.getStatus()).isEqualTo(NOT_FOUND)).hasMessageContaining(message);
	}

	private void errandExists() {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, "NS", "2281")).thenReturn(Optional.of(ErrandEntity.create().withId(ERRAND_ID)));
	}
}
