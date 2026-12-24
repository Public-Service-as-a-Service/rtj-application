package se.sundsvall.rtjmanagement.core.service;

import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.Root;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.domain.Specification;
import se.sundsvall.dept44.problem.ThrowableProblem;
import se.sundsvall.rtjmanagement.core.api.model.Errand;
import se.sundsvall.rtjmanagement.core.api.model.PatchErrand;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.core.integration.db.model.ErrandEntity;
import se.sundsvall.rtjmanagement.core.service.event.ErrandAssigned;
import se.sundsvall.rtjmanagement.core.service.event.ErrandCreated;
import se.sundsvall.rtjmanagement.core.service.event.ErrandDeleted;
import se.sundsvall.rtjmanagement.core.service.event.ErrandStatusChanged;
import se.sundsvall.rtjmanagement.core.service.registry.ErrandTypeContribution;
import se.sundsvall.rtjmanagement.core.service.registry.ErrandTypeRegistry;
import se.sundsvall.rtjmanagement.core.service.registry.ErrandTypeRegistryTestSupport;
import se.sundsvall.rtjmanagement.operaton.service.ProcessService;
import se.sundsvall.rtjmanagement.shared.NotificationRequest;

import static java.time.temporal.ChronoUnit.SECONDS;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@ExtendWith(MockitoExtension.class)
@SuppressWarnings("unchecked")
class ErrandServiceTest {

	private static final String ERRAND_ID = "errand-1";

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private ApplicationEventPublisher eventPublisher;

	@Mock
	private ProcessService processService;

	@Spy
	private ErrandTypeRegistry errandTypeRegistry = ErrandTypeRegistryTestSupport.registry(ErrandTypeContribution.builder("EGENSOTNING")
		.allowedTransition("REGISTERED", "ONGOING", "DECIDED").build());

	@InjectMocks
	private ErrandService service;

	@Captor
	private ArgumentCaptor<Object> events;

	@Captor
	private ArgumentCaptor<Specification<ErrandEntity>> specification;

	@Test
	void createStartsProcessAndPublishesEvents() {
		final var saved = ErrandEntity.create().withId(ERRAND_ID).withTypeSlug("EGENSOTNING").withApplicantEmail("anna@example.se")
			.withProcessDefinitionName("Egensotning").withReporterUserId("anna").withAssignedUserId("jane01doe");
		when(errandRepository.save(any())).thenReturn(saved);
		when(processService.startProcess("2281", "Egensotning", ERRAND_ID,
			Map.of("errandId", ERRAND_ID, "municipalityId", "2281", "namespace", "NS", "applicantEmail", "anna@example.se", "extra", 1))).thenReturn(Optional.of("process-1"));

		assertThat(service.createErrand("2281", "NS", Errand.create().withTitle("Ansökan").withProcessVariables(Map.of("extra", 1)))).isEqualTo(ERRAND_ID);

		verify(errandRepository).save(ErrandEntity.create().withTitle("Ansökan").withNamespace("NS").withMunicipalityId("2281"));
		assertThat(saved.getProcessInstanceId()).isEqualTo("process-1");
		verify(eventPublisher, times(2)).publishEvent(events.capture());
		assertThat(events.getAllValues().getFirst()).isInstanceOfSatisfying(ErrandCreated.class, event -> {
			assertThat(event.errandId()).isEqualTo(ERRAND_ID);
			assertThat(event.typeSlug()).isEqualTo("EGENSOTNING");
			assertThat(event.municipalityId()).isEqualTo("2281");
			assertThat(event.namespace()).isEqualTo("NS");
			assertThat(event.reporterUserId()).isEqualTo("anna");
			assertThat(event.assignedUserId()).isEqualTo("jane01doe");
			assertThat(event.timestamp()).isCloseTo(OffsetDateTime.now(), within(5, SECONDS));
		});
		assertThat(events.getAllValues().getLast()).isEqualTo(new NotificationRequest("2281", "NS", ERRAND_ID, "jane01doe", "anna", "CREATE", "ERRAND", "New errand assigned to you"));
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = {
		" ", "anna"
	})
	void createDoesNotNotifyWithoutAssigneeOrWhenSelfAssigned(final String assignee) {
		when(errandRepository.save(any())).thenReturn(ErrandEntity.create().withId(ERRAND_ID).withReporterUserId("anna").withAssignedUserId(assignee));
		when(processService.startProcess(any(), any(), any(), any())).thenReturn(Optional.empty());

		service.createErrand("2281", "NS", Errand.create());

		verify(eventPublisher).publishEvent(any(ErrandCreated.class));
		verifyNoMoreInteractions(eventPublisher);
	}

	@Test
	void startProcessSavesInstanceId() {
		final var errand = errandExists(ErrandEntity.create());
		when(processService.startProcess("2281", "Egensotning", ERRAND_ID, Map.of("errandId", ERRAND_ID, "municipalityId", "2281", "namespace", "NS"))).thenReturn(Optional.of("process-1"));

		assertThat(service.startProcess("2281", "NS", ERRAND_ID, "Egensotning", null)).contains("process-1");

		assertThat(errand.getProcessInstanceId()).isEqualTo("process-1");
		verify(errandRepository).save(errand);
	}

	@Test
	void startProcessWithoutDefinitionSavesNothing() {
		errandExists(ErrandEntity.create());
		when(processService.startProcess(any(), any(), any(), any())).thenReturn(Optional.empty());

		assertThat(service.startProcess("2281", "NS", ERRAND_ID, null, null)).isEmpty();

		verify(errandRepository, never()).save(any());
	}

	@Test
	void read() {
		errandExists(ErrandEntity.create().withTitle("Ansökan"));

		assertThat(service.readErrand("2281", "NS", ERRAND_ID)).isEqualTo(Errand.create().withId(ERRAND_ID).withTitle("Ansökan"));
	}

	@Test
	void missingErrand() {
		final var message = "No errand with id 'errand-1' found in namespace 'NS' for municipality id '2281'";

		assertNotFound(() -> service.readErrand("2281", "NS", ERRAND_ID), message);
		assertNotFound(() -> service.updateErrand("2281", "NS", ERRAND_ID, PatchErrand.create()), message);
		assertNotFound(() -> service.deleteErrand("2281", "NS", ERRAND_ID), message);
		assertNotFound(() -> service.startProcess("2281", "NS", ERRAND_ID, "x", null), message);
		verifyNoInteractions(eventPublisher, processService);
	}

	@Test
	void findAppliesCallersFilterAndPaging() {
		final var pageable = PageRequest.of(1, 1);
		final var filter = mock(Specification.class);
		final var root = mock(Root.class);
		final var cb = mock(CriteriaBuilder.class);
		when(errandRepository.findAll(specification.capture(), eq(pageable))).thenReturn(new PageImpl<>(List.of(ErrandEntity.create().withId(ERRAND_ID)), pageable, 2));

		final var response = service.findErrands("2281", "NS", filter, "sök", pageable);
		specification.getValue().toPredicate(root, null, cb);

		assertThat(response.getErrands()).containsExactly(Errand.create().withId(ERRAND_ID));
		assertThat(response.getMetaData().getTotalRecords()).isEqualTo(2);
		verify(filter).toPredicate(root, null, cb);
		verify(cb).equal(root.get("namespace"), "NS");
		verify(cb).equal(root.get("municipalityId"), "2281");
	}

	@Test
	void findWithoutFilter() {
		final var pageable = PageRequest.of(0, 10);
		when(errandRepository.findAll(specification.capture(), eq(pageable))).thenReturn(new PageImpl<>(List.of()));

		assertThat(service.findErrands("2281", "NS", null, null, pageable).getErrands()).isEmpty();
	}

	@Test
	void updatePublishesStatusChangeAndAssignment() {
		final var errand = errandExists(ErrandEntity.create().withTypeSlug("EGENSOTNING").withStatus("REGISTERED").withAssignedUserId("old").withReporterUserId("anna"));

		service.updateErrand("2281", "NS", ERRAND_ID, PatchErrand.create().withStatus("DECIDED").withAssignedUserId("jane01doe"));

		verify(errandRepository).save(errand);
		verify(eventPublisher, times(3)).publishEvent(events.capture());
		assertThat(events.getAllValues().get(0)).isInstanceOfSatisfying(ErrandStatusChanged.class, event -> {
			assertThat(event.errandId()).isEqualTo(ERRAND_ID);
			assertThat(event.fromStatus()).isEqualTo("REGISTERED");
			assertThat(event.toStatus()).isEqualTo("DECIDED");
		});
		assertThat(events.getAllValues().get(1)).isInstanceOfSatisfying(ErrandAssigned.class, event -> {
			assertThat(event.previousAssignee()).isEqualTo("old");
			assertThat(event.newAssignee()).isEqualTo("jane01doe");
		});
		assertThat(events.getAllValues().get(2)).isEqualTo(new NotificationRequest("2281", "NS", ERRAND_ID, "jane01doe", "anna", "UPDATE", "ERRAND", "Errand reassigned to you"));
	}

	@Test
	void updateWithoutChangesPublishesNothing() {
		errandExists(ErrandEntity.create().withStatus("REGISTERED").withAssignedUserId("jane01doe"));

		service.updateErrand("2281", "NS", ERRAND_ID, PatchErrand.create().withStatus("REGISTERED").withAssignedUserId("jane01doe").withTitle("Ny titel"));

		verifyNoInteractions(eventPublisher);
	}

	@ParameterizedTest
	@CsvSource(nullValues = "NULL", value = {
		"EGENSOTNING, DECIDED, REGISTERED", "EGENSOTNING, REGISTERED, OKAND", "EGENSOTNING, NULL, OKAND", "EGENSOTNING, GAMMAL, OKAND"
	})
	void updateRejectsStatusChangeThatIsNotAllowed(final String typeSlug, final String from, final String to) {
		final var errand = errandExists(ErrandEntity.create().withTypeSlug(typeSlug).withStatus(from));
		final var patch = PatchErrand.create().withStatus(to).withTitle("Ny titel");

		assertThatThrownBy(() -> service.updateErrand("2281", "NS", ERRAND_ID, patch))
			.isInstanceOfSatisfying(ThrowableProblem.class, problem -> assertThat(problem.getStatus()).isEqualTo(CONFLICT))
			.hasMessageContaining("can not go from status '%s' to '%s'".formatted(from, to));
		assertThat(errand.getStatus()).isEqualTo(from);
		assertThat(errand.getTitle()).isNull();
		verify(errandRepository, never()).save(any());
		verifyNoInteractions(eventPublisher);
	}

	@ParameterizedTest
	@CsvSource(nullValues = "NULL", value = {
		"EGENSOTNING, REGISTERED, ONGOING", "EGENSOTNING, DECIDED, DECIDED", "EGENSOTNING, NULL, REGISTERED", "EGENSOTNING, GAMMAL, ONGOING", "TILLSYN, CLOSED, FOLLOW_UP", "NULL, A, B"
	})
	void updateAcceptsAllowedStatusChange(final String typeSlug, final String from, final String to) {
		final var errand = errandExists(ErrandEntity.create().withTypeSlug(typeSlug).withStatus(from));

		service.updateErrand("2281", "NS", ERRAND_ID, PatchErrand.create().withStatus(to));

		assertThat(errand.getStatus()).isEqualTo(to);
		verify(errandRepository).save(errand);
	}

	@Test
	void updateOfErrandWithoutStatus() {
		final var errand = errandExists(ErrandEntity.create());

		service.updateErrand("2281", "NS", ERRAND_ID, PatchErrand.create().withTitle("Ny titel"));

		assertThat(errand.getTitle()).isEqualTo("Ny titel");
		verify(errandRepository).save(errand);
		verifyNoInteractions(eventPublisher);
	}

	@Test
	void deletePublishesEvent() {
		final var errand = errandExists(ErrandEntity.create().withTypeSlug("EGENSOTNING"));

		service.deleteErrand("2281", "NS", ERRAND_ID);

		verify(errandRepository).delete(errand);
		verify(eventPublisher).publishEvent(events.capture());
		assertThat(events.getValue()).isInstanceOfSatisfying(ErrandDeleted.class, event -> {
			assertThat(event.errandId()).isEqualTo(ERRAND_ID);
			assertThat(event.typeSlug()).isEqualTo("EGENSOTNING");
		});
	}

	private static void assertNotFound(final ThrowingCallable call, final String message) {
		assertThatThrownBy(call).isInstanceOfSatisfying(ThrowableProblem.class, problem -> assertThat(problem.getStatus()).isEqualTo(NOT_FOUND)).hasMessageContaining(message);
	}

	private ErrandEntity errandExists(final ErrandEntity errand) {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, "NS", "2281")).thenReturn(Optional.of(errand.withId(ERRAND_ID)));
		return errand;
	}
}
