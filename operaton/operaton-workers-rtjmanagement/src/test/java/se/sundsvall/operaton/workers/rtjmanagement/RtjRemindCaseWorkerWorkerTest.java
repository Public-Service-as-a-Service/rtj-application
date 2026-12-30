package se.sundsvall.operaton.workers.rtjmanagement;

import generated.se.sundsvall.rtjmanagement.CreateNote;
import generated.se.sundsvall.rtjmanagement.Errand;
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

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RtjRemindCaseWorkerWorkerTest {

	private static final String TASK_ID = "task-1";
	private static final String WORKER_ID = "rtj-remind-case-worker-worker";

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
			.putValue("description", "Beslut senast 2027-03-10"));
	}

	@Test
	void remindsTheAssignedCaseWorkerWithANote() {
		stubErrand("handlaggare");
		when(rtjManagementClientMock.createNotification(any(), any(), any(), any())).thenReturn(ResponseEntity.ok().build());

		execute("first", "second");

		final var note = ArgumentCaptor.forClass(CreateNote.class);
		verify(rtjManagementClientMock).createNote(eq("2281"), eq("my-namespace"), eq("errand-123"), note.capture());
		assertThat(note.getValue().getAuthor()).isEqualTo("Processmotorn");
		assertThat(note.getValue().getBody()).isEqualTo("Beslut senast 2027-03-10");
		final var notification = ArgumentCaptor.forClass(Notification.class);
		verify(rtjManagementClientMock).createNotification(eq("2281"), eq("my-namespace"), eq("errand-123"), notification.capture());
		assertThat(notification.getValue().getOwnerId()).isEqualTo("handlaggare");
		assertThat(notification.getValue().getDescription()).isEqualTo("Beslut senast 2027-03-10");
		verify(externalTaskServiceMock).complete(TASK_ID, WORKER_ID, Map.of());
	}

	@Test
	void remindsEveryCaseWorkerWhenNobodyIsAssignedEvenIfOneFails() {
		stubErrand(null);
		when(rtjManagementClientMock.createNotification(any(), any(), any(), any()))
			.thenThrow(new IllegalStateException("unavailable"))
			.thenReturn(ResponseEntity.ok().build());

		execute("first", "second");

		final var captor = ArgumentCaptor.forClass(Notification.class);
		verify(rtjManagementClientMock, times(2)).createNotification(any(), any(), any(), captor.capture());
		assertThat(captor.getAllValues()).extracting(Notification::getOwnerId).containsExactly("first", "second");
		verify(externalTaskServiceMock).complete(TASK_ID, WORKER_ID, Map.of());
	}

	@Test
	void isRetriedWhenTheNoteCannotBeSaved() {
		stubErrand("handlaggare");
		when(rtjManagementClientMock.createNote(any(), any(), any(), any())).thenThrow(new IllegalStateException("unavailable"));

		execute();

		verify(rtjManagementClientMock, never()).createNotification(any(), any(), any(), any());
		verify(externalTaskServiceMock, never()).complete(any(), any(), any());
	}

	private void stubErrand(final String assignedUserId) {
		when(rtjManagementClientMock.readErrand("2281", "my-namespace", "errand-123")).thenReturn(new Errand().assignedUserId(assignedUserId));
	}

	private void execute(final String... caseWorkers) {
		new RtjRemindCaseWorkerWorker(externalTaskServiceMock, rtjManagementClientMock, new RtjManagementProperties("http://rtj:8080", "k".repeat(32), 5, 30, List.of(caseWorkers))).execute();
	}
}
