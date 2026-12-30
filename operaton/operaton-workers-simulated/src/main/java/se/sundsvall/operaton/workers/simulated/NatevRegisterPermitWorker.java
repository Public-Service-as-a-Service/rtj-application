package se.sundsvall.operaton.workers.simulated;

import org.operaton.bpm.engine.ExternalTaskService;
import org.operaton.bpm.engine.externaltask.LockedExternalTask;
import org.springframework.stereotype.Component;
import se.sundsvall.dept44.scheduling.Dept44Scheduled;
import se.sundsvall.operaton.workers.framework.annotation.TopicWorker;

@Component
@TopicWorker(
	topic = "natev-register-permit",
	description = "SIMULATED. Registers an explosives permit and its approved persons in NATEV. Answers with a made-up reference.",
	inputVariables = {
		AbstractSimulatedWorker.VAR_ERRAND_ID
	},
	outputVariables = {
		AbstractSimulatedWorker.VAR_REFERENS,
		AbstractSimulatedWorker.VAR_DATUM
	})
public class NatevRegisterPermitWorker extends AbstractSimulatedWorker {

	public NatevRegisterPermitWorker(final ExternalTaskService externalTaskService, final SimulationProperties properties) {
		super(externalTaskService, properties, "natev");
	}

	@Dept44Scheduled(cron = "${scheduler.natev-register-permit.cron:*/5 * * * * *}", name = "natev-register-permit-worker", lockAtMostFor = "PT30S")
	public void execute() {
		processTasks();
	}

	@Override
	protected void verifyInput(final LockedExternalTask task) {
		// The errand is all that the registration needs.
	}
}
