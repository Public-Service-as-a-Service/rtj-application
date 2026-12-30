package se.sundsvall.operaton.workers.simulated;

import org.operaton.bpm.engine.ExternalTaskService;
import org.springframework.stereotype.Component;
import se.sundsvall.dept44.scheduling.Dept44Scheduled;
import se.sundsvall.operaton.workers.framework.annotation.TopicWorker;

@Component
@TopicWorker(
	topic = "miljokontoret-request-consultation",
	description = "SIMULATED. Consults the municipal environmental office on an application. Answers with a made-up reference.",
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
public class MiljokontoretRequestConsultationWorker extends AbstractSimulatedRemissWorker {

	public MiljokontoretRequestConsultationWorker(final ExternalTaskService externalTaskService, final SimulationProperties properties) {
		super(externalTaskService, properties, "miljokontoret");
	}

	@Dept44Scheduled(cron = "${scheduler.miljokontoret-request-consultation.cron:*/5 * * * * *}", name = "miljokontoret-request-consultation-worker", lockAtMostFor = "PT30S")
	public void execute() {
		processTasks();
	}
}
