package se.sundsvall.operaton.workers.rtjmanagement;

import java.util.Map;
import org.operaton.bpm.engine.ExternalTaskService;
import org.operaton.bpm.engine.externaltask.LockedExternalTask;
import org.springframework.stereotype.Component;
import se.sundsvall.dept44.scheduling.Dept44Scheduled;
import se.sundsvall.operaton.workers.framework.AbstractTopicWorker;
import se.sundsvall.operaton.workers.framework.annotation.TopicWorker;

@Component
@TopicWorker(
	topic = "rtj-check-remiss",
	description = "Checks whether a remiss on an errand in RtjManagement has been answered.",
	inputVariables = {
		AbstractTopicWorker.VAR_MUNICIPALITY_ID,
		RtjCheckRemissWorker.VAR_NAMESPACE,
		RtjCheckRemissWorker.VAR_ERRAND_ID,
		RtjCheckRemissWorker.VAR_REMISS_ID
	},
	outputVariables = {
		RtjCheckRemissWorker.VAR_BESVARAD
	})
public class RtjCheckRemissWorker extends AbstractTopicWorker {

	static final String VAR_NAMESPACE = "namespace";
	static final String VAR_ERRAND_ID = "errandId";
	static final String VAR_REMISS_ID = "remissId";
	static final String VAR_BESVARAD = "besvarad";

	private static final String RESPONDED = "RESPONDED";

	private final RtjManagementClient rtjManagementClient;

	public RtjCheckRemissWorker(final ExternalTaskService externalTaskService, final RtjManagementClient rtjManagementClient) {
		super(externalTaskService);
		this.rtjManagementClient = rtjManagementClient;
	}

	@Dept44Scheduled(cron = "${scheduler.rtj-check-remiss.cron:*/5 * * * * *}", name = "rtj-check-remiss-worker", lockAtMostFor = "PT30S")
	public void execute() {
		processTasks();
	}

	@Override
	protected Map<String, Object> handle(final LockedExternalTask task) {
		final var remiss = rtjManagementClient.readRemiss(
			requireVariable(task, VAR_MUNICIPALITY_ID, String.class),
			requireVariable(task, VAR_NAMESPACE, String.class),
			requireVariable(task, VAR_ERRAND_ID, String.class),
			requireVariable(task, VAR_REMISS_ID, String.class));

		return Map.of(VAR_BESVARAD, RESPONDED.equals(remiss.getStatus()));
	}
}
