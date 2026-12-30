package se.sundsvall.operaton.workers.simulated;

import org.operaton.bpm.engine.ExternalTaskService;
import org.springframework.stereotype.Component;
import se.sundsvall.dept44.scheduling.Dept44Scheduled;
import se.sundsvall.operaton.workers.framework.annotation.TopicWorker;

@Component
@TopicWorker(
	topic = "polisen-request-statement",
	description = "SIMULATED. Asks the police for a statement on an application. Answers with a made-up reference.",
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
public class PolisenRequestStatementWorker extends AbstractSimulatedRemissWorker {

	public PolisenRequestStatementWorker(final ExternalTaskService externalTaskService, final SimulationProperties properties) {
		super(externalTaskService, properties, "polisen");
	}

	@Dept44Scheduled(cron = "${scheduler.polisen-request-statement.cron:*/5 * * * * *}", name = "polisen-request-statement-worker", lockAtMostFor = "PT30S")
	public void execute() {
		processTasks();
	}
}
