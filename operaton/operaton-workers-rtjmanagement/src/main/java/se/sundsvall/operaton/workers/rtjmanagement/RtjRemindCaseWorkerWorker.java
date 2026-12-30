package se.sundsvall.operaton.workers.rtjmanagement;

import generated.se.sundsvall.rtjmanagement.CreateNote;
import generated.se.sundsvall.rtjmanagement.Notification;
import java.util.List;
import java.util.Map;
import org.operaton.bpm.engine.ExternalTaskService;
import org.operaton.bpm.engine.externaltask.LockedExternalTask;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import se.sundsvall.dept44.scheduling.Dept44Scheduled;
import se.sundsvall.operaton.workers.framework.AbstractTopicWorker;
import se.sundsvall.operaton.workers.framework.annotation.TopicWorker;
import se.sundsvall.operaton.workers.rtjmanagement.configuration.RtjManagementProperties;

import static generated.se.sundsvall.rtjmanagement.Notification.SubTypeEnum.ERRAND;
import static generated.se.sundsvall.rtjmanagement.Notification.TypeEnum.CREATE;
import static se.sundsvall.dept44.util.LogUtils.sanitizeForLogging;

/** The note is what must not be lost. A notification that cannot be created is logged and skipped. */
@Component
@TopicWorker(
	topic = "rtj-remind-case-worker",
	description = "Reminds the case worker of an errand in RtjManagement about something to do, with a note on the errand and a notification. An errand that nobody is assigned to notifies the users in integration.rtj-management.case-workers.",
	inputVariables = {
		AbstractTopicWorker.VAR_MUNICIPALITY_ID,
		RtjRemindCaseWorkerWorker.VAR_NAMESPACE,
		RtjRemindCaseWorkerWorker.VAR_ERRAND_ID,
		RtjRemindCaseWorkerWorker.VAR_DESCRIPTION
	})
public class RtjRemindCaseWorkerWorker extends AbstractTopicWorker {

	static final String VAR_NAMESPACE = "namespace";
	static final String VAR_ERRAND_ID = "errandId";
	static final String VAR_DESCRIPTION = "description";

	private static final String AUTHOR = "Processmotorn";
	private static final String CREATED_BY = "processmotor";
	private static final Logger LOG = LoggerFactory.getLogger(RtjRemindCaseWorkerWorker.class);

	private final RtjManagementClient rtjManagementClient;
	private final RtjManagementProperties properties;

	public RtjRemindCaseWorkerWorker(final ExternalTaskService externalTaskService, final RtjManagementClient rtjManagementClient, final RtjManagementProperties properties) {
		super(externalTaskService);
		this.rtjManagementClient = rtjManagementClient;
		this.properties = properties;
	}

	@Dept44Scheduled(cron = "${scheduler.rtj-remind-case-worker.cron:*/5 * * * * *}", name = "rtj-remind-case-worker-worker", lockAtMostFor = "PT30S")
	public void execute() {
		processTasks();
	}

	@Override
	protected Map<String, Object> handle(final LockedExternalTask task) {
		final var municipalityId = requireVariable(task, VAR_MUNICIPALITY_ID, String.class);
		final var namespace = requireVariable(task, VAR_NAMESPACE, String.class);
		final var errandId = requireVariable(task, VAR_ERRAND_ID, String.class);
		final var description = requireVariable(task, VAR_DESCRIPTION, String.class);

		final var assigned = rtjManagementClient.readErrand(municipalityId, namespace, errandId).getAssignedUserId();
		rtjManagementClient.createNote(municipalityId, namespace, errandId, new CreateNote().author(AUTHOR).body(description));

		var recipients = properties.caseWorkers();
		if (StringUtils.hasText(assigned)) {
			recipients = List.of(assigned);
		}
		recipients.forEach(caseWorker -> notifyCaseWorker(municipalityId, namespace, errandId, description, caseWorker));
		return emptyOutput();
	}

	private void notifyCaseWorker(final String municipalityId, final String namespace, final String errandId, final String description, final String caseWorker) {
		try {
			rtjManagementClient.createNotification(municipalityId, namespace, errandId, new Notification()
				.ownerId(caseWorker)
				.createdBy(CREATED_BY)
				.type(CREATE)
				.subType(ERRAND)
				.description(description));
		} catch (final RuntimeException e) {
			LOG.warn("Could not notify a case worker about errand {}: {}", sanitizeForLogging(errandId), sanitizeForLogging(e.getMessage()));
		}
	}
}
