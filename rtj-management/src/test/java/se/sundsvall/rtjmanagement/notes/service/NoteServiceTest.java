package se.sundsvall.rtjmanagement.notes.service;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import se.sundsvall.dept44.problem.ThrowableProblem;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.core.integration.db.model.ErrandEntity;
import se.sundsvall.rtjmanagement.notes.api.model.CreateNote;
import se.sundsvall.rtjmanagement.notes.api.model.Note;
import se.sundsvall.rtjmanagement.notes.integration.db.NoteRepository;
import se.sundsvall.rtjmanagement.notes.integration.db.model.NoteEntity;
import se.sundsvall.rtjmanagement.notes.service.event.NoteAdded;

import static java.time.temporal.ChronoUnit.SECONDS;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@ExtendWith(MockitoExtension.class)
class NoteServiceTest {

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private NoteRepository repository;

	@Mock
	private ApplicationEventPublisher eventPublisher;

	@InjectMocks
	private NoteService service;

	@Captor
	private ArgumentCaptor<NoteEntity> entityCaptor;

	@Test
	void addSavesAndPublishesEvent() {
		errandExists();
		when(repository.save(any())).thenAnswer(invocation -> invocation.<NoteEntity>getArgument(0).withId("note-1"));

		assertThat(service.add("2281", "NS", "errand-1", new CreateNote("Ringde sökanden", "jane01doe"))).isEqualTo("note-1");

		verify(repository).save(entityCaptor.capture());
		final var saved = entityCaptor.getValue();
		assertThat(saved.getErrandId()).isEqualTo("errand-1");
		assertThat(saved.getBody()).isEqualTo("Ringde sökanden");
		assertThat(saved.getCreated()).isCloseTo(OffsetDateTime.now(), within(5, SECONDS));
		verify(eventPublisher).publishEvent(new NoteAdded("note-1", "errand-1", "jane01doe", saved.getCreated()));
	}

	@Test
	void listAndRead() {
		errandExists();
		final var created = OffsetDateTime.parse("2026-01-01T00:00:00Z");
		final var entity = NoteEntity.create().withId("note-1").withErrandId("errand-1").withBody("Text").withAuthor("jane01doe").withCreated(created);
		final var expected = Note.create().withId("note-1").withErrandId("errand-1").withBody("Text").withAuthor("jane01doe").withCreated(created);
		when(repository.findByErrandIdOrderByCreatedDesc("errand-1")).thenReturn(List.of(entity));
		when(repository.findByErrandIdAndId("errand-1", "note-1")).thenReturn(Optional.of(entity));

		assertThat(service.listForErrand("2281", "NS", "errand-1")).containsExactly(expected);
		assertThat(service.read("2281", "NS", "errand-1", "note-1")).isEqualTo(expected);
	}

	@Test
	void delete() {
		final var entity = NoteEntity.create().withId("note-1");
		errandExists();
		when(repository.findByErrandIdAndId("errand-1", "note-1")).thenReturn(Optional.of(entity));

		service.delete("2281", "NS", "errand-1", "note-1");

		verify(repository).delete(entity);
	}

	@Test
	void noteOnAnotherErrandIsNotFound() {
		errandExists();

		assertNotFound(() -> service.read("2281", "NS", "errand-1", "note-2"), "No note with id 'note-2' found on errand with id 'errand-1'");
		assertNotFound(() -> service.delete("2281", "NS", "errand-1", "note-2"), "No note with id 'note-2' found on errand with id 'errand-1'");
		verify(repository, never()).delete(any());
	}

	@Test
	void errandInAnotherNamespaceIsNotFound() {
		final var note = new CreateNote("Text", "jane01doe");

		assertNotFound(() -> service.add("2281", "NS", "errand-1", note), "No errand with id 'errand-1'");
		assertNotFound(() -> service.listForErrand("2281", "NS", "errand-1"), "No errand with id 'errand-1'");
		assertNotFound(() -> service.read("2281", "NS", "errand-1", "note-1"), "No errand with id 'errand-1'");
		assertNotFound(() -> service.delete("2281", "NS", "errand-1", "note-1"), "No errand with id 'errand-1'");
		verifyNoInteractions(repository, eventPublisher);
	}

	private void errandExists() {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId("errand-1", "NS", "2281")).thenReturn(Optional.of(ErrandEntity.create()));
	}

	private static void assertNotFound(final ThrowingCallable call, final String message) {
		assertThatThrownBy(call).isInstanceOfSatisfying(ThrowableProblem.class, problem -> assertThat(problem.getStatus()).isEqualTo(NOT_FOUND)).hasMessageContaining(message);
	}
}
