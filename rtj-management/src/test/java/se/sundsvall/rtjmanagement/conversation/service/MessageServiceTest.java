package se.sundsvall.rtjmanagement.conversation.service;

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
import se.sundsvall.rtjmanagement.conversation.api.model.CreateMessage;
import se.sundsvall.rtjmanagement.conversation.api.model.Message;
import se.sundsvall.rtjmanagement.conversation.integration.db.MessageRepository;
import se.sundsvall.rtjmanagement.conversation.integration.db.model.MessageEntity;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.core.integration.db.model.ErrandEntity;
import se.sundsvall.rtjmanagement.shared.MessagePosted;

import static java.time.temporal.ChronoUnit.SECONDS;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@ExtendWith(MockitoExtension.class)
class MessageServiceTest {

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private MessageRepository repository;

	@Mock
	private ApplicationEventPublisher eventPublisher;

	@InjectMocks
	private MessageService service;

	@Captor
	private ArgumentCaptor<MessageEntity> entityCaptor;

	@Test
	void postSavesAndPublishesEvent() {
		errandExists();
		when(repository.save(any())).thenAnswer(invocation -> invocation.<MessageEntity>getArgument(0).withId("message-1"));

		assertThat(service.post("2281", "NS", "errand-1", new CreateMessage("OUTBOUND", "Komplettera", "jane01doe"))).isEqualTo("message-1");

		verify(repository).save(entityCaptor.capture());
		final var saved = entityCaptor.getValue();
		assertThat(saved.getBody()).isEqualTo("Komplettera");
		assertThat(saved.getCreated()).isCloseTo(OffsetDateTime.now(), within(5, SECONDS));
		verify(eventPublisher).publishEvent(new MessagePosted("message-1", "errand-1", "OUTBOUND", "jane01doe", saved.getCreated()));
	}

	@Test
	void listForErrand() {
		errandExists();
		final var created = OffsetDateTime.parse("2026-01-01T00:00:00Z");
		when(repository.findByErrandIdOrderByCreatedAsc("errand-1")).thenReturn(List.of(entity(created)));

		assertThat(service.listForErrand("2281", "NS", "errand-1")).containsExactly(message(created));
	}

	@Test
	void read() {
		errandExists();
		final var created = OffsetDateTime.parse("2026-01-01T00:00:00Z");
		when(repository.findByErrandIdAndId("errand-1", "message-1")).thenReturn(Optional.of(entity(created)));

		assertThat(service.read("2281", "NS", "errand-1", "message-1")).isEqualTo(message(created));
	}

	private static MessageEntity entity(final OffsetDateTime created) {
		return MessageEntity.create().withId("message-1").withErrandId("errand-1").withDirection("INBOUND").withBody("Hej").withAuthor("anna").withCreated(created);
	}

	private static Message message(final OffsetDateTime created) {
		return Message.create().withId("message-1").withErrandId("errand-1").withDirection("INBOUND").withBody("Hej").withAuthor("anna").withCreated(created);
	}

	@Test
	void messageOnAnotherErrandIsNotFound() {
		errandExists();

		assertNotFound(() -> service.read("2281", "NS", "errand-1", "message-2"), "No message with id 'message-2' found on errand with id 'errand-1'");
	}

	@Test
	void errandInAnotherNamespaceIsNotFound() {
		final var message = new CreateMessage("OUTBOUND", "Text", "jane01doe");

		assertNotFound(() -> service.post("2281", "NS", "errand-1", message), "No errand with id 'errand-1'");
		assertNotFound(() -> service.listForErrand("2281", "NS", "errand-1"), "No errand with id 'errand-1'");
		assertNotFound(() -> service.read("2281", "NS", "errand-1", "message-1"), "No errand with id 'errand-1'");
		verifyNoInteractions(repository, eventPublisher);
	}

	private void errandExists() {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId("errand-1", "NS", "2281")).thenReturn(Optional.of(ErrandEntity.create()));
	}

	private static void assertNotFound(final ThrowingCallable call, final String message) {
		assertThatThrownBy(call).isInstanceOfSatisfying(ThrowableProblem.class, problem -> assertThat(problem.getStatus()).isEqualTo(NOT_FOUND)).hasMessageContaining(message);
	}
}
