package se.sundsvall.operaton.workers.simulated;

import org.operaton.bpm.engine.ExternalTaskService;
import org.operaton.bpm.engine.externaltask.LockedExternalTask;

/** A remiss that rtj-management already holds, on its way to the authority that is to answer it. */
abstract class AbstractSimulatedRemissWorker extends AbstractSimulatedWorker {

	static final String VAR_REMISS_ID = "remissId";
	static final String VAR_RECIPIENT = "recipient";
	static final String VAR_DUE_AT = "dueAt";

	protected AbstractSimulatedRemissWorker(final ExternalTaskService externalTaskService, final SimulationProperties properties, final String system) {
		super(externalTaskService, properties, system);
	}

	@Override
	protected void verifyInput(final LockedExternalTask task) {
		requireVariable(task, VAR_REMISS_ID, String.class);
		requireVariable(task, VAR_RECIPIENT, String.class);
		requireVariable(task, VAR_DUE_AT, String.class);
	}
}
