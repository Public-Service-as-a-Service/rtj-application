package se.sundsvall.operaton.workers.simulated;

import org.operaton.bpm.engine.ExternalTaskService;
import org.operaton.bpm.engine.externaltask.LockedExternalTask;
import org.springframework.stereotype.Component;
import se.sundsvall.dept44.scheduling.Dept44Scheduled;
import se.sundsvall.operaton.workers.framework.annotation.TopicWorker;

@Component
@TopicWorker(
	topic = "daedalos-register-permit",
	description = "SIMULATED. Registers a permit, its validity and scope on the business in DAEDALOS. Answers with a made-up reference.",
	inputVariables = {
		AbstractSimulatedWorker.VAR_ERRAND_ID,
		DaedalosRegisterPermitWorker.VAR_GILTIGT_TILL
	},
	outputVariables = {
		AbstractSimulatedWorker.VAR_REFERENS,
		AbstractSimulatedWorker.VAR_DATUM
	})
public class DaedalosRegisterPermitWorker extends AbstractSimulatedWorker {

	static final String VAR_GILTIGT_TILL = "giltigtTill";

	public DaedalosRegisterPermitWorker(final ExternalTaskService externalTaskService, final SimulationProperties properties) {
		super(externalTaskService, properties, "daedalos");
	}

	@Dept44Scheduled(cron = "${scheduler.daedalos-register-permit.cron:*/5 * * * * *}", name = "daedalos-register-permit-worker", lockAtMostFor = "PT30S")
	public void execute() {
		processTasks();
	}

	@Override
	protected void verifyInput(final LockedExternalTask task) {
		requireVariable(task, VAR_GILTIGT_TILL, String.class);
	}
}
