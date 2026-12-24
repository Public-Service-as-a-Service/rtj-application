package se.sundsvall.rtjmanagement.decisions.service;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import se.sundsvall.dept44.problem.ThrowableProblem;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.core.integration.db.model.ErrandEntity;
import se.sundsvall.rtjmanagement.decisions.api.model.Decision;
import se.sundsvall.rtjmanagement.decisions.integration.db.DecisionRepository;
import se.sundsvall.rtjmanagement.decisions.integration.db.model.DecisionEntity;
import se.sundsvall.rtjmanagement.shared.DecisionRecorded;
import se.sundsvall.rtjmanagement.shared.NotificationRequest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@ExtendWith(MockitoExtension.class)
class DecisionServiceTest {

	private static final String ERRAND_ID = "errand-1";
	private static final OffsetDateTime CREATED = OffsetDateTime.parse("2026-01-01T00:00:00Z");

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private DecisionRepository repository;

	@Mock
	private ApplicationEventPublisher eventPublisher;

	@InjectMocks
	private DecisionService service;

	@Test
	void createNotifiesReporterAndAssigneeAndPublishesDecision() {
		errandExists(ErrandEntity.create().withReporterUserId("anna").withAssignedUserId("jane01doe"));
		saves();

		assertThat(service.create("2281", "NS", ERRAND_ID, decision())).isEqualTo("id-1");

		verify(eventPublisher).publishEvent(notification("anna"));
		verify(eventPublisher).publishEvent(notification("jane01doe"));
		verify(eventPublisher).publishEvent(new DecisionRecorded("id-1", ERRAND_ID, "EGENSOTNING", "APPROVED", "Motivering", "chef01", CREATED));
		verifyNoMoreInteractions(eventPublisher);
	}

	@Test
	void createNotifiesOnceWhenReporterIsAssignee() {
		errandExists(ErrandEntity.create().withReporterUserId("jane01doe").withAssignedUserId("jane01doe"));
		saves();

		service.create("2281", "NS", ERRAND_ID, decision());

		verify(eventPublisher, times(1)).publishEvent(notification("jane01doe"));
	}

	@Test
	void createWithoutRecipientsOnlyPublishesDecision() {
		errandExists(ErrandEntity.create());
		saves();

		service.create("2281", "NS", ERRAND_ID, decision());

		verify(eventPublisher).publishEvent(any(DecisionRecorded.class));
		verifyNoMoreInteractions(eventPublisher);
	}

	@Test
	void readAndDelete() {
		final var entity = DecisionEntity.create().withId("id-1").withValue("APPROVED");
		errandExists(ErrandEntity.create());
		when(repository.findByErrandIdAndId(ERRAND_ID, "id-1")).thenReturn(Optional.of(entity));

		assertThat(service.read("2281", "NS", ERRAND_ID, "id-1")).isEqualTo(Decision.create().withId("id-1").withValue("APPROVED"));
		service.delete("2281", "NS", ERRAND_ID, "id-1");

		verify(repository).delete(entity);
	}

	@Test
	void readAll() {
		errandExists(ErrandEntity.create());
		when(repository.findByErrandIdOrderByCreatedDesc(ERRAND_ID)).thenReturn(List.of(DecisionEntity.create().withId("id-1").withValue("APPROVED")));

		assertThat(service.readAll("2281", "NS", ERRAND_ID)).containsExactly(Decision.create().withId("id-1").withValue("APPROVED"));
	}

	@Test
	void missing() {
		errandExists(ErrandEntity.create());

		assertNotFound(() -> service.read("2281", "NS", ERRAND_ID, "saknas"), "No decision with id 'saknas'");
		assertNotFound(() -> service.delete("2281", "NS", ERRAND_ID, "saknas"), "No decision with id 'saknas'");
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

	private void errandExists(final ErrandEntity errand) {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, "NS", "2281")).thenReturn(Optional.of(errand.withId(ERRAND_ID).withTypeSlug("EGENSOTNING")));
	}

	private void saves() {
		when(repository.save(any())).thenAnswer(invocation -> invocation.<DecisionEntity>getArgument(0).withId("id-1").withCreated(CREATED));
	}

	private static Decision decision() {
		return Decision.create().withDecisionType("FINAL").withValue("APPROVED").withDescription("Motivering").withCreatedBy("chef01");
	}

	private static NotificationRequest notification(final String owner) {
		return new NotificationRequest("2281", "NS", ERRAND_ID, owner, "chef01", "CREATE", "DECISION", "Decision recorded: FINAL = APPROVED");
	}
}
