package se.sundsvall.rtjmanagement.remiss.service;

import java.time.LocalDate;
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
import se.sundsvall.rtjmanagement.remiss.api.model.Remiss;
import se.sundsvall.rtjmanagement.remiss.integration.db.RemissRepository;
import se.sundsvall.rtjmanagement.remiss.integration.db.model.RemissEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@ExtendWith(MockitoExtension.class)
class RemissServiceTest {

	private static final String ERRAND_ID = "errand-1";

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private RemissRepository repository;

	@InjectMocks
	private RemissService service;

	@Test
	void createFillsInDefaults() {
		errandExists();
		when(repository.save(any())).thenAnswer(invocation -> invocation.<RemissEntity>getArgument(0).withId("id-1"));
		final var before = LocalDate.now();

		assertThat(service.create("2281", "NS", ERRAND_ID, Remiss.create().withInstans("POLIS"))).isEqualTo("id-1");

		final var captor = ArgumentCaptor.forClass(RemissEntity.class);
		verify(repository).save(captor.capture());
		assertThat(captor.getValue().getErrandId()).isEqualTo(ERRAND_ID);
		assertThat(captor.getValue().getStatus()).isEqualTo("SENT");
		assertThat(captor.getValue().getSentAt()).isBetween(before, LocalDate.now());
	}

	@Test
	void createKeepsGivenValues() {
		errandExists();
		when(repository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
		final var sentAt = LocalDate.of(2026, 1, 1);

		service.create("2281", "NS", ERRAND_ID, Remiss.create().withInstans("POLIS").withRecipient("Polisen").withSentAt(sentAt).withDueAt(sentAt.plusDays(30)).withStatus("RESPONDED").withResponseText("Ja"));

		verify(repository).save(RemissEntity.create().withErrandId(ERRAND_ID).withInstans("POLIS").withRecipient("Polisen").withSentAt(sentAt).withDueAt(sentAt.plusDays(30)).withStatus("RESPONDED").withResponseText("Ja"));
	}

	@Test
	void registerResponse() {
		final var entity = RemissEntity.create().withStatus("SENT");
		errandExists();
		when(repository.findByErrandIdAndId(ERRAND_ID, "id-1")).thenReturn(Optional.of(entity));

		service.registerResponse("2281", "NS", ERRAND_ID, "id-1", "Ingen erinran");

		assertThat(entity).isEqualTo(RemissEntity.create().withStatus("RESPONDED").withResponseText("Ingen erinran"));
		verify(repository).save(entity);
	}

	@Test
	void readAndDelete() {
		final var entity = RemissEntity.create().withId("id-1").withInstans("POLIS");
		errandExists();
		when(repository.findByErrandIdAndId(ERRAND_ID, "id-1")).thenReturn(Optional.of(entity));

		assertThat(service.read("2281", "NS", ERRAND_ID, "id-1")).isEqualTo(Remiss.create().withId("id-1").withInstans("POLIS"));
		service.delete("2281", "NS", ERRAND_ID, "id-1");

		verify(repository).delete(entity);
	}

	@Test
	void readAll() {
		errandExists();
		when(repository.findByErrandIdOrderByCreatedDesc(ERRAND_ID)).thenReturn(List.of(RemissEntity.create().withId("id-1").withInstans("POLIS")));

		assertThat(service.readAll("2281", "NS", ERRAND_ID)).containsExactly(Remiss.create().withId("id-1").withInstans("POLIS"));
	}

	@Test
	void missing() {
		errandExists();

		assertNotFound(() -> service.read("2281", "NS", ERRAND_ID, "saknas"), "No remiss with id 'saknas'");
		assertNotFound(() -> service.delete("2281", "NS", ERRAND_ID, "saknas"), "No remiss with id 'saknas'");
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
