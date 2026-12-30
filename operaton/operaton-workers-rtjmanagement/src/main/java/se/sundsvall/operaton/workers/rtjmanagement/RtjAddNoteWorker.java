package se.sundsvall.operaton.workers.rtjmanagement;

import generated.se.sundsvall.rtjmanagement.CreateNote;
import java.util.Map;
import org.operaton.bpm.engine.ExternalTaskService;
import org.operaton.bpm.engine.externaltask.LockedExternalTask;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import se.sundsvall.dept44.scheduling.Dept44Scheduled;
import se.sundsvall.operaton.workers.framework.AbstractTopicWorker;
import se.sundsvall.operaton.workers.framework.annotation.TopicWorker;

import static se.sundsvall.dept44.util.LogUtils.sanitizeForLogging;

/** Tells the case worker what the process has done, in the timeline of the errand. */
@Component
@TopicWorker(
	topic = "rtj-add-note",
	description = "Adds a note to an errand in RtjManagement, signed Processmotorn. A first line that starts with #tillstand and JSON also changes what the case workers' view shows as done.",
	inputVariables = {
		AbstractTopicWorker.VAR_MUNICIPALITY_ID,
		RtjAddNoteWorker.VAR_NAMESPACE,
		RtjAddNoteWorker.VAR_ERRAND_ID,
		RtjAddNoteWorker.VAR_BODY
	})
public class RtjAddNoteWorker extends AbstractTopicWorker {

	static final String VAR_NAMESPACE = "namespace";
	static final String VAR_ERRAND_ID = "errandId";
	static final String VAR_BODY = "body";

	private static final String AUTHOR = "Processmotorn";
	private static final Logger LOG = LoggerFactory.getLogger(RtjAddNoteWorker.class);

	private final RtjManagementClient rtjManagementClient;

	public RtjAddNoteWorker(final ExternalTaskService externalTaskService, final RtjManagementClient rtjManagementClient) {
		super(externalTaskService);
		this.rtjManagementClient = rtjManagementClient;
	}

	@Dept44Scheduled(cron = "${scheduler.rtj-add-note.cron:*/5 * * * * *}", name = "rtj-add-note-worker", lockAtMostFor = "PT30S")
	public void execute() {
		processTasks();
	}

	@Override
	protected Map<String, Object> handle(final LockedExternalTask task) {
		final var errandId = requireVariable(task, VAR_ERRAND_ID, String.class);
		rtjManagementClient.createNote(
			requireVariable(task, VAR_MUNICIPALITY_ID, String.class),
			requireVariable(task, VAR_NAMESPACE, String.class),
			errandId,
			new CreateNote().author(AUTHOR).body(requireVariable(task, VAR_BODY, String.class)));

		LOG.info("Note added to errand {}", sanitizeForLogging(errandId));
		return emptyOutput();
	}
}
