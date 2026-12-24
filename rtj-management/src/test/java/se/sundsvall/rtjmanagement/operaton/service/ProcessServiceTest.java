package se.sundsvall.rtjmanagement.operaton.service;

import generated.se.sundsvall.operaton.CorrelationMessageRequest;
import generated.se.sundsvall.operaton.ProcessDefinitionResponse;
import generated.se.sundsvall.operaton.ProcessDefinitionsResponse;
import generated.se.sundsvall.operaton.ProcessInstanceResponse;
import generated.se.sundsvall.operaton.StartProcessInstanceRequest;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import se.sundsvall.dept44.problem.ThrowableProblem;
import se.sundsvall.rtjmanagement.operaton.integration.OperatonClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.BAD_REQUEST;

@ExtendWith(MockitoExtension.class)
class ProcessServiceTest {

	@Mock
	private OperatonClient client;

	@InjectMocks
	private ProcessService service;

	@Test
	void startsProcessByName() {
		final var variables = Map.<String, Object>of("errandId", "errand-1");
		when(client.getProcessDefinitionsByName("2281", "Egensotning")).thenReturn(new ProcessDefinitionsResponse().processDefinitions(List.of(new ProcessDefinitionResponse().key("egensotning-process"))));
		when(client.startProcessInstance("2281", new StartProcessInstanceRequest().processDefinitionKey("egensotning-process").businessKey("errand-1").variables(variables)))
			.thenReturn(new ProcessInstanceResponse().id("process-1"));

		assertThat(service.startProcess("2281", "Egensotning", "errand-1", variables)).contains("process-1");
	}

	@Test
	void withoutNameNothingIsStarted() {
		assertThat(service.startProcess("2281", null, "errand-1", Map.of())).isEmpty();
		verifyNoInteractions(client);
	}

	@Test
	void unknownDefinition() {
		when(client.getProcessDefinitionsByName("2281", "Okänd")).thenReturn(new ProcessDefinitionsResponse().processDefinitions(List.of()));

		assertThatThrownBy(() -> service.startProcess("2281", "Okänd", "errand-1", null))
			.isInstanceOfSatisfying(ThrowableProblem.class, problem -> assertThat(problem.getStatus()).isEqualTo(BAD_REQUEST))
			.hasMessageContaining("No Operaton process definition found with name 'Okänd'");
		verify(client, never()).startProcessInstance(any(), any());
	}

	@Test
	void correlateMessage() {
		service.correlateMessage("2281", "Beslut", "errand-1", Map.of("decision", "APPROVE"));
		service.correlateMessage("2281", "Komplettering", "errand-1", null);

		verify(client).correlateMessage("2281", new CorrelationMessageRequest().messageName("Beslut").businessKey("errand-1").processVariables(Map.of("decision", "APPROVE")));
		verify(client).correlateMessage("2281", new CorrelationMessageRequest().messageName("Komplettering").businessKey("errand-1").processVariables(Map.of()));
	}
}
