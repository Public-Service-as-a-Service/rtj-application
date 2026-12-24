package se.sundsvall.rtjmanagement.notes.service;

import java.util.List;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.notes.api.model.CreateNote;
import se.sundsvall.rtjmanagement.notes.api.model.Note;
import se.sundsvall.rtjmanagement.notes.integration.db.NoteRepository;
import se.sundsvall.rtjmanagement.notes.integration.db.model.NoteEntity;
import se.sundsvall.rtjmanagement.notes.service.event.NoteAdded;

import static java.time.OffsetDateTime.now;
import static java.time.ZoneId.systemDefault;
import static java.time.temporal.ChronoUnit.MILLIS;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@Service
@Transactional
public class NoteService {

	private static final String ERRAND_NOT_FOUND_MESSAGE = "No errand with id '%s' found in namespace '%s' for municipality id '%s'";

	private final ErrandRepository errandRepository;
	private final NoteRepository repository;
	private final ApplicationEventPublisher events;

	NoteService(final ErrandRepository errandRepository, final NoteRepository repository, final ApplicationEventPublisher events) {
		this.errandRepository = errandRepository;
		this.repository = repository;
		this.events = events;
	}

	public String add(final String municipalityId, final String namespace, final String errandId, final CreateNote request) {
		verifyErrandExists(municipalityId, namespace, errandId);

		final var timestamp = now(systemDefault()).truncatedTo(MILLIS);
		final var saved = repository.save(NoteEntity.create()
			.withErrandId(errandId)
			.withBody(request.body())
			.withAuthor(request.author())
			.withCreated(timestamp));

		events.publishEvent(new NoteAdded(saved.getId(), errandId, request.author(), timestamp));
		return saved.getId();
	}

	@Transactional(readOnly = true)
	public List<Note> listForErrand(final String municipalityId, final String namespace, final String errandId) {
		verifyErrandExists(municipalityId, namespace, errandId);

		return repository.findByErrandIdOrderByCreatedDesc(errandId).stream()
			.map(NoteService::toNote)
			.toList();
	}

	@Transactional(readOnly = true)
	public Note read(final String municipalityId, final String namespace, final String errandId, final String noteId) {
		return toNote(findNote(municipalityId, namespace, errandId, noteId));
	}

	public void delete(final String municipalityId, final String namespace, final String errandId, final String noteId) {
		repository.delete(findNote(municipalityId, namespace, errandId, noteId));
	}

	private void verifyErrandExists(final String municipalityId, final String namespace, final String errandId) {
		if (errandRepository.findByIdAndNamespaceAndMunicipalityId(errandId, namespace, municipalityId).isEmpty()) {
			throw Problem.valueOf(NOT_FOUND, ERRAND_NOT_FOUND_MESSAGE.formatted(errandId, namespace, municipalityId));
		}
	}

	private NoteEntity findNote(final String municipalityId, final String namespace, final String errandId, final String noteId) {
		verifyErrandExists(municipalityId, namespace, errandId);
		return repository.findByErrandIdAndId(errandId, noteId)
			.orElseThrow(() -> Problem.valueOf(NOT_FOUND, "No note with id '" + noteId + "' found on errand with id '" + errandId + "'"));
	}

	private static Note toNote(final NoteEntity e) {
		return Note.create()
			.withId(e.getId())
			.withErrandId(e.getErrandId())
			.withBody(e.getBody())
			.withAuthor(e.getAuthor())
			.withCreated(e.getCreated());
	}
}
