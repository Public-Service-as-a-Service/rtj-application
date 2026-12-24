package se.sundsvall.operaton.workers.rtjmanagement;

import generated.se.sundsvall.rtjmanagement.Notification;
import java.util.Map;
import org.operaton.bpm.engine.ExternalTaskService;
import org.operaton.bpm.engine.externaltask.LockedExternalTask;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import se.sundsvall.dept44.scheduling.Dept44Scheduled;
import se.sundsvall.operaton.workers.framework.AbstractTopicWorker;
import se.sundsvall.operaton.workers.framework.annotation.TopicWorker;
import se.sundsvall.operaton.workers.rtjmanagement.configuration.RtjManagementProperties;

import static generated.se.sundsvall.rtjmanagement.Notification.SubTypeEnum.ERRAND;
import static generated.se.sundsvall.rtjmanagement.Notification.TypeEnum.CREATE;
import static se.sundsvall.dept44.util.LogUtils.sanitizeForLogging;

/** A notification that cannot be created is logged and skipped, so that it never stops the handling of the errand. */
@Component
@TopicWorker(
	topic = "rtj-notify-case-workers",
	description = "Notifies the case workers listed in integration.rtj-management.case-workers about an errand in RtjManagement. A notification that fails is logged and does not stop the process.",
	inputVariables = {
		AbstractTopicWorker.VAR_MUNICIPALITY_ID,
		RtjNotifyCaseWorkersWorker.VAR_NAMESPACE,
		RtjNotifyCaseWorkersWorker.VAR_ERRAND_ID,
		RtjNotifyCaseWorkersWorker.VAR_DESCRIPTION
	})
public class RtjNotifyCaseWorkersWorker extends AbstractTopicWorker {

	static final String VAR_NAMESPACE = "namespace";
	static final String VAR_ERRAND_ID = "errandId";
	static final String VAR_DESCRIPTION = "description";

	private static final String CREATED_BY = "processmotor";
	private static final Logger LOG = LoggerFactory.getLogger(RtjNotifyCaseWorkersWorker.class);

	private final RtjManagementClient rtjManagementClient;
	private final RtjManagementProperties properties;

	public RtjNotifyCaseWorkersWorker(final ExternalTaskService externalTaskService, final RtjManagementClient rtjManagementClient, final RtjManagementProperties properties) {
		super(externalTaskService);
		this.rtjManagementClient = rtjManagementClient;
		this.properties = properties;
	}

	@Dept44Scheduled(cron = "${scheduler.rtj-notify-case-workers.cron:*/5 * * * * *}", name = "rtj-notify-case-workers-worker", lockAtMostFor = "PT30S")
	public void execute() {
		processTasks();
	}

	@Override
	protected Map<String, Object> handle(final LockedExternalTask task) {
		final var municipalityId = requireVariable(task, VAR_MUNICIPALITY_ID, String.class);
		final var namespace = requireVariable(task, VAR_NAMESPACE, String.class);
		final var errandId = requireVariable(task, VAR_ERRAND_ID, String.class);
		final var description = requireVariable(task, VAR_DESCRIPTION, String.class);

		properties.caseWorkers().forEach(caseWorker -> notifyCaseWorker(municipalityId, namespace, errandId, description, caseWorker));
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
