package se.sundsvall.operaton.workers.rtjmanagement;

import generated.se.sundsvall.rtjmanagement.EmailRequest;
import generated.se.sundsvall.rtjmanagement.EmailResult;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Answers;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.operaton.bpm.engine.ExternalTaskService;
import org.operaton.bpm.engine.externaltask.LockedExternalTask;
import org.operaton.bpm.engine.variable.VariableMap;
import org.operaton.bpm.engine.variable.Variables;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SendEmailWorkerTest {

	private static final EmailRequest REQUEST = new EmailRequest().emailAddress("test@example.com").subject("Test Subject").message("Test message");

	@Mock(answer = Answers.RETURNS_DEEP_STUBS)
	private ExternalTaskService externalTaskServiceMock;

	@Mock
	private RtjManagementClient rtjManagementClientMock;

	@Mock
	private LockedExternalTask taskMock;

	@InjectMocks
	private SendEmailWorker worker;

	@Test
	void executePollsForTasks() {
		worker.execute();

		verify(externalTaskServiceMock).fetchAndLock(10, "send-email-worker");
	}

	@Test
	void handleSendsTheEmail() {
		when(taskMock.getVariables()).thenReturn(variables());
		when(rtjManagementClientMock.sendEmail("2281", "EGENSOTNING", REQUEST)).thenReturn(new EmailResult().messageId("msg-123"));

		assertThat(worker.handle(taskMock)).isEqualTo(Map.of("messageId", "msg-123"));
	}

	@Test
	void handleWithUnknownMessageId() {
		when(taskMock.getVariables()).thenReturn(variables());
		when(rtjManagementClientMock.sendEmail("2281", "EGENSOTNING", REQUEST)).thenReturn(new EmailResult());

		assertThat(worker.handle(taskMock)).isEqualTo(Map.of("messageId", "unknown"));
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"municipalityId", "namespace", "emailAddress", "subject", "message"
	})
	void handleThrowsWhenAVariableIsMissing(final String missing) {
		final var variables = variables();
		variables.remove(missing);
		when(taskMock.getId()).thenReturn("task-1");
		when(taskMock.getVariables()).thenReturn(variables);

		assertThatThrownBy(() -> worker.handle(taskMock)).hasMessage("Required process variable '%s' is missing on task task-1", missing);
		verifyNoInteractions(rtjManagementClientMock);
	}

	private static VariableMap variables() {
		return Variables.createVariables()
			.putValue("municipalityId", "2281")
			.putValue("namespace", "EGENSOTNING")
			.putValue("emailAddress", "test@example.com")
			.putValue("subject", "Test Subject")
			.putValue("message", "Test message");
	}
}
