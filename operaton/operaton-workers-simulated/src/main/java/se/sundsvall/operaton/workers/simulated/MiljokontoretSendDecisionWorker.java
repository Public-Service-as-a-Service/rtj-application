package se.sundsvall.operaton.workers.simulated;

import org.operaton.bpm.engine.ExternalTaskService;
import org.operaton.bpm.engine.externaltask.LockedExternalTask;
import org.springframework.stereotype.Component;
import se.sundsvall.dept44.scheduling.Dept44Scheduled;
import se.sundsvall.operaton.workers.framework.annotation.TopicWorker;

@Component
@TopicWorker(
	topic = "miljokontoret-send-decision",
	description = "SIMULATED. Sends a copy of a permit decision to the environmental office. Answers with a made-up reference.",
	inputVariables = {
		AbstractSimulatedWorker.VAR_ERRAND_ID,
		AbstractSimulatedRemissWorker.VAR_RECIPIENT
	},
	outputVariables = {
		AbstractSimulatedWorker.VAR_REFERENS,
		AbstractSimulatedWorker.VAR_DATUM
	})
public class MiljokontoretSendDecisionWorker extends AbstractSimulatedWorker {

	public MiljokontoretSendDecisionWorker(final ExternalTaskService externalTaskService, final SimulationProperties properties) {
		super(externalTaskService, properties, "miljokontoret");
	}

	@Dept44Scheduled(cron = "${scheduler.miljokontoret-send-decision.cron:*/5 * * * * *}", name = "miljokontoret-send-decision-worker", lockAtMostFor = "PT30S")
	public void execute() {
		processTasks();
	}

	@Override
	protected void verifyInput(final LockedExternalTask task) {
		requireVariable(task, AbstractSimulatedRemissWorker.VAR_RECIPIENT, String.class);
	}
}
