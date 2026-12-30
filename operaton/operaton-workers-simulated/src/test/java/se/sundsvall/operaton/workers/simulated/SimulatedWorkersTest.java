package se.sundsvall.operaton.workers.simulated;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.function.BiFunction;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.operaton.bpm.engine.ExternalTaskService;
import org.operaton.bpm.engine.externaltask.ExternalTaskQueryBuilder;
import org.operaton.bpm.engine.externaltask.ExternalTaskQueryTopicBuilder;
import org.operaton.bpm.engine.externaltask.LockedExternalTask;
import org.operaton.bpm.engine.variable.VariableMap;
import org.operaton.bpm.engine.variable.Variables;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SimulatedWorkersTest {

	@Mock
	private ExternalTaskService externalTaskServiceMock;

	@Captor
	private ArgumentCaptor<Map<String, Object>> outputCaptor;

	private static Arguments worker(final String topic, final String system, final BiFunction<ExternalTaskService, SimulationProperties, AbstractSimulatedWorker> constructor) {
		return Arguments.of(topic, system, constructor);
	}

	static Stream<Arguments> workers() {
		return Stream.of(
			worker("polisen-request-statement", "polisen", PolisenRequestStatementWorker::new),
			worker("miljokontoret-request-consultation", "miljokontoret", MiljokontoretRequestConsultationWorker::new),
			worker("remissinstans-send-remiss", "remissinstans", RemissinstansSendRemissWorker::new),
			worker("miljokontoret-send-decision", "miljokontoret", MiljokontoretSendDecisionWorker::new),
			worker("natev-register-permit", "natev", NatevRegisterPermitWorker::new),
			worker("natev-remove-permit", "natev", NatevRemovePermitWorker::new),
			worker("daedalos-register-permit", "daedalos", DaedalosRegisterPermitWorker::new),
			worker("daedalos-remove-permit", "daedalos", DaedalosRemovePermitWorker::new));
	}

	private static VariableMap input() {
		return Variables.createVariables()
			.putValue("errandId", "errand-1")
			.putValue("remissId", "remiss-1")
			.putValue("recipient", "Mottagaren")
			.putValue("dueAt", "2027-01-20")
			.putValue("giltigtTill", "2029-12-31");
	}

	private void stubTask(final String topic, final VariableMap variables) {
		final var queryBuilder = mock(ExternalTaskQueryBuilder.class);
		final var topicBuilder = mock(ExternalTaskQueryTopicBuilder.class);
		final var task = mock(LockedExternalTask.class);
		when(externalTaskServiceMock.fetchAndLock(anyInt(), eq(topic + "-worker"))).thenReturn(queryBuilder);
		when(queryBuilder.topic(eq(topic), anyLong())).thenReturn(topicBuilder);
		when(topicBuilder.execute()).thenReturn(List.of(task));
		when(task.getId()).thenReturn("task-1");
		lenient().when(task.getVariables()).thenReturn(variables);
	}

	private static void execute(final AbstractSimulatedWorker worker) throws ReflectiveOperationException {
		worker.getClass().getMethod("execute").invoke(worker);
	}

	@ParameterizedTest
	@MethodSource("workers")
	void answersWithAReferenceThatShowsItIsSimulated(final String topic, final String system, final BiFunction<ExternalTaskService, SimulationProperties, AbstractSimulatedWorker> constructor) throws ReflectiveOperationException {
		stubTask(topic, input());

		execute(constructor.apply(externalTaskServiceMock, new SimulationProperties(List.of(system))));

		verify(externalTaskServiceMock).complete(eq("task-1"), eq(topic + "-worker"), outputCaptor.capture());
		assertThat(outputCaptor.getValue()).containsOnlyKeys("referens", "datum").containsEntry("datum", LocalDate.now().toString());
		assertThat(outputCaptor.getValue().get("referens")).asString().matches("SIMULERAD-" + system.toUpperCase() + "-[0-9a-f]{8}");
	}

	@ParameterizedTest
	@MethodSource("workers")
	void becomesAnIncidentWhereTheSystemIsNotSimulated(final String topic, final String system, final BiFunction<ExternalTaskService, SimulationProperties, AbstractSimulatedWorker> constructor) throws ReflectiveOperationException {
		stubTask(topic, input());

		execute(constructor.apply(externalTaskServiceMock, new SimulationProperties(List.of("something-else"))));

		verify(externalTaskServiceMock).handleFailure(eq("task-1"), eq(topic + "-worker"), contains("'" + system + "' is not built yet"), eq(0), eq(0L));
		verify(externalTaskServiceMock, never()).complete(any(), any(), any());
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"errandId", "remissId", "recipient", "dueAt"
	})
	void aRemissNeedsEverythingTheRealIntegrationWillNeed(final String missing) {
		final var variables = input();
		variables.remove(missing);
		stubTask("polisen-request-statement", variables);

		new PolisenRequestStatementWorker(externalTaskServiceMock, new SimulationProperties(List.of("polisen"))).execute();

		verify(externalTaskServiceMock).handleFailure(eq("task-1"), any(), contains("'" + missing + "' is missing"), eq(0), eq(0L));
	}

	@Test
	void theRegistrationInNatevNeedsTheErrand() {
		stubTask("natev-register-permit", Variables.createVariables());

		new NatevRegisterPermitWorker(externalTaskServiceMock, new SimulationProperties(List.of("natev"))).execute();

		verify(externalTaskServiceMock).handleFailure(eq("task-1"), any(), contains("'errandId' is missing"), eq(0), eq(0L));
	}

	@Test
	void aCopyOfTheDecisionNeedsARecipientAndDaedalosNeedsTheValidity() {
		stubTask("miljokontoret-send-decision", Variables.createVariables().putValue("errandId", "errand-1"));
		stubTask("daedalos-register-permit", Variables.createVariables().putValue("errandId", "errand-1"));

		new MiljokontoretSendDecisionWorker(externalTaskServiceMock, new SimulationProperties(List.of("miljokontoret"))).execute();
		new DaedalosRegisterPermitWorker(externalTaskServiceMock, new SimulationProperties(List.of("daedalos"))).execute();

		verify(externalTaskServiceMock).handleFailure(eq("task-1"), any(), contains("'recipient' is missing"), eq(0), eq(0L));
		verify(externalTaskServiceMock).handleFailure(eq("task-1"), any(), contains("'giltigtTill' is missing"), eq(0), eq(0L));
	}
}
