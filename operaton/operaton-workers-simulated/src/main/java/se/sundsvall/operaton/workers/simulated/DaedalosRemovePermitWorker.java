package se.sundsvall.operaton.workers.simulated;

import org.operaton.bpm.engine.ExternalTaskService;
import org.operaton.bpm.engine.externaltask.LockedExternalTask;
import org.springframework.stereotype.Component;
import se.sundsvall.dept44.scheduling.Dept44Scheduled;
import se.sundsvall.operaton.workers.framework.annotation.TopicWorker;

@Component
@TopicWorker(
	topic = "daedalos-remove-permit",
	description = "SIMULATED. Removes a revoked permit from DAEDALOS. Answers with a made-up reference.",
	inputVariables = {
		AbstractSimulatedWorker.VAR_ERRAND_ID
	},
	outputVariables = {
		AbstractSimulatedWorker.VAR_REFERENS,
		AbstractSimulatedWorker.VAR_DATUM
	})
public class DaedalosRemovePermitWorker extends AbstractSimulatedWorker {

	public DaedalosRemovePermitWorker(final ExternalTaskService externalTaskService, final SimulationProperties properties) {
		super(externalTaskService, properties, "daedalos");
	}

	@Dept44Scheduled(cron = "${scheduler.daedalos-remove-permit.cron:*/5 * * * * *}", name = "daedalos-remove-permit-worker", lockAtMostFor = "PT30S")
	public void execute() {
		processTasks();
	}

	@Override
	protected void verifyInput(final LockedExternalTask task) {
		// The errand is all that the call needs.
	}
}
