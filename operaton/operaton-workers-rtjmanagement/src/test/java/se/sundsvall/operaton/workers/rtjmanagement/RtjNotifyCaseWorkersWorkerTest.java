package se.sundsvall.operaton.workers.rtjmanagement;

import generated.se.sundsvall.rtjmanagement.Notification;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.operaton.bpm.engine.ExternalTaskService;
import org.operaton.bpm.engine.externaltask.ExternalTaskQueryBuilder;
import org.operaton.bpm.engine.externaltask.ExternalTaskQueryTopicBuilder;
import org.operaton.bpm.engine.externaltask.LockedExternalTask;
import org.operaton.bpm.engine.variable.Variables;
import org.springframework.http.ResponseEntity;
import se.sundsvall.operaton.workers.rtjmanagement.configuration.RtjManagementProperties;

import static generated.se.sundsvall.rtjmanagement.Notification.SubTypeEnum.ERRAND;
import static generated.se.sundsvall.rtjmanagement.Notification.TypeEnum.CREATE;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RtjNotifyCaseWorkersWorkerTest {

	private static final String TASK_ID = "task-1";
	private static final String WORKER_ID = "rtj-notify-case-workers-worker";

	@Mock
	private ExternalTaskService externalTaskServiceMock;

	@Mock
	private RtjManagementClient rtjManagementClientMock;

	@Mock
	private ExternalTaskQueryBuilder queryBuilderMock;

	@Mock
	private ExternalTaskQueryTopicBuilder topicBuilderMock;

	@Mock
	private LockedExternalTask taskMock;

	@BeforeEach
	void setUp() {
		when(externalTaskServiceMock.fetchAndLock(anyInt(), any())).thenReturn(queryBuilderMock);
		when(queryBuilderMock.topic(any(), anyLong())).thenReturn(topicBuilderMock);
		when(topicBuilderMock.execute()).thenReturn(List.of(taskMock));
		when(taskMock.getId()).thenReturn(TASK_ID);
		when(taskMock.getVariables()).thenReturn(Variables.createVariables()
			.putValue("municipalityId", "2281")
			.putValue("namespace", "my-namespace")
			.putValue("errandId", "errand-123")
			.putValue("description", "New errand to review"));
	}

	@Test
	void notifiesEveryCaseWorker() {
		when(rtjManagementClientMock.createNotification(any(), any(), any(), any())).thenReturn(ResponseEntity.ok().build());

		execute("first", "second");

		final var captor = ArgumentCaptor.forClass(Notification.class);
		verify(rtjManagementClientMock, times(2)).createNotification(eq("2281"), eq("my-namespace"), eq("errand-123"), captor.capture());
		assertThat(captor.getAllValues()).extracting(Notification::getOwnerId).containsExactly("first", "second");
		assertThat(captor.getAllValues()).allSatisfy(notification -> {
			assertThat(notification.getCreatedBy()).isEqualTo("processmotor");
			assertThat(notification.getType()).isEqualTo(CREATE);
			assertThat(notification.getSubType()).isEqualTo(ERRAND);
			assertThat(notification.getDescription()).isEqualTo("New errand to review");
		});
		verify(externalTaskServiceMock).complete(TASK_ID, WORKER_ID, Map.of());
	}

	@Test
	void continuesWhenANotificationFails() {
		when(rtjManagementClientMock.createNotification(any(), any(), any(), any()))
			.thenThrow(new IllegalStateException("unavailable"))
			.thenReturn(ResponseEntity.ok().build());

		execute("first", "second");

		verify(rtjManagementClientMock, times(2)).createNotification(any(), any(), any(), any());
		verify(externalTaskServiceMock).complete(TASK_ID, WORKER_ID, Map.of());
	}

	@Test
	void completesWithoutCaseWorkers() {
		execute();

		verifyNoInteractions(rtjManagementClientMock);
		verify(externalTaskServiceMock).complete(TASK_ID, WORKER_ID, Map.of());
	}

	private void execute(final String... caseWorkers) {
		new RtjNotifyCaseWorkersWorker(externalTaskServiceMock, rtjManagementClientMock, new RtjManagementProperties("http://rtj:8080", "k".repeat(32), 5, 30, List.of(caseWorkers))).execute();
	}
}
