package se.sundsvall.operaton.workers.simulated;

import org.operaton.bpm.engine.ExternalTaskService;
import org.operaton.bpm.engine.externaltask.LockedExternalTask;
import org.springframework.stereotype.Component;
import se.sundsvall.dept44.scheduling.Dept44Scheduled;
import se.sundsvall.operaton.workers.framework.annotation.TopicWorker;

@Component
@TopicWorker(
	topic = "natev-remove-permit",
	description = "SIMULATED. Removes a revoked explosives permit from NATEV. Answers with a made-up reference.",
	inputVariables = {
		AbstractSimulatedWorker.VAR_ERRAND_ID
	},
	outputVariables = {
		AbstractSimulatedWorker.VAR_REFERENS,
		AbstractSimulatedWorker.VAR_DATUM
	})
public class NatevRemovePermitWorker extends AbstractSimulatedWorker {

	public NatevRemovePermitWorker(final ExternalTaskService externalTaskService, final SimulationProperties properties) {
		super(externalTaskService, properties, "natev");
	}

	@Dept44Scheduled(cron = "${scheduler.natev-remove-permit.cron:*/5 * * * * *}", name = "natev-remove-permit-worker", lockAtMostFor = "PT30S")
	public void execute() {
		processTasks();
	}

	@Override
	protected void verifyInput(final LockedExternalTask task) {
		// The errand is all that the call needs.
	}
}
