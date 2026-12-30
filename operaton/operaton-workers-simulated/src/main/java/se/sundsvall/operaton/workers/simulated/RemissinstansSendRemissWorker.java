package se.sundsvall.operaton.workers.simulated;

import org.operaton.bpm.engine.ExternalTaskService;
import org.springframework.stereotype.Component;
import se.sundsvall.dept44.scheduling.Dept44Scheduled;
import se.sundsvall.operaton.workers.framework.annotation.TopicWorker;

@Component
@TopicWorker(
	topic = "remissinstans-send-remiss",
	description = "SIMULATED. Sends a remiss to any other authority, such as the county board. Answers with a made-up reference.",
	inputVariables = {
		AbstractSimulatedWorker.VAR_ERRAND_ID,
		AbstractSimulatedRemissWorker.VAR_REMISS_ID,
		AbstractSimulatedRemissWorker.VAR_RECIPIENT,
		AbstractSimulatedRemissWorker.VAR_DUE_AT
	},
	outputVariables = {
		AbstractSimulatedWorker.VAR_REFERENS,
		AbstractSimulatedWorker.VAR_DATUM
	})
public class RemissinstansSendRemissWorker extends AbstractSimulatedRemissWorker {

	public RemissinstansSendRemissWorker(final ExternalTaskService externalTaskService, final SimulationProperties properties) {
		super(externalTaskService, properties, "remissinstans");
	}

	@Dept44Scheduled(cron = "${scheduler.remissinstans-send-remiss.cron:*/5 * * * * *}", name = "remissinstans-send-remiss-worker", lockAtMostFor = "PT30S")
	public void execute() {
		processTasks();
	}
}
