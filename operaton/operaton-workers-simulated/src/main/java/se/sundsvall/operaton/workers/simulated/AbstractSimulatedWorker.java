package se.sundsvall.operaton.workers.simulated;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;
import java.util.UUID;
import org.operaton.bpm.engine.ExternalTaskService;
import org.operaton.bpm.engine.externaltask.LockedExternalTask;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import se.sundsvall.operaton.workers.framework.AbstractTopicWorker;
import se.sundsvall.operaton.workers.framework.NonRetryableTaskException;

import static se.sundsvall.dept44.util.LogUtils.sanitizeForLogging;

/**
 * Stands in for an external system that the service has no integration with yet. The worker checks its input and
 * answers
 * with a made-up reference, and nothing leaves the service. An environment that does not simulate the system gets an
 * incident instead of a made-up answer.
 */
abstract class AbstractSimulatedWorker extends AbstractTopicWorker {

	static final String VAR_ERRAND_ID = "errandId";
	static final String VAR_REFERENS = "referens";
	static final String VAR_DATUM = "datum";

	private static final Logger LOG = LoggerFactory.getLogger(AbstractSimulatedWorker.class);
	private static final String NOT_CONNECTED = "The integration with '%s' is not built yet, and this environment does not simulate it";

	private final SimulationProperties properties;
	private final String system;

	protected AbstractSimulatedWorker(final ExternalTaskService externalTaskService, final SimulationProperties properties, final String system) {
		super(externalTaskService);
		this.properties = properties;
		this.system = system;
	}

	@Override
	protected Map<String, Object> handle(final LockedExternalTask task) {
		if (!properties.systems().contains(system)) {
			throw new NonRetryableTaskException(NOT_CONNECTED.formatted(system));
		}
		final var errandId = requireVariable(task, VAR_ERRAND_ID, String.class);
		verifyInput(task);

		final var referens = "SIMULERAD-%s-%s".formatted(system.toUpperCase(), UUID.randomUUID().toString().substring(0, 8));
		LOG.info("[SIMULATED] {} answered with {} for errand {}", system, referens, sanitizeForLogging(errandId));
		return Map.of(VAR_REFERENS, referens, VAR_DATUM, LocalDate.now(ZoneId.systemDefault()).toString());
	}

	/** Fails on input that the real integration will need, so that a model is ready for it. */
	protected abstract void verifyInput(LockedExternalTask task);
}
