package se.sundsvall.operaton.workers.rtjmanagement;

import generated.se.sundsvall.rtjmanagement.Remiss;
import java.net.URI;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import org.operaton.bpm.engine.ExternalTaskService;
import org.operaton.bpm.engine.externaltask.LockedExternalTask;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import se.sundsvall.dept44.scheduling.Dept44Scheduled;
import se.sundsvall.operaton.workers.framework.AbstractTopicWorker;
import se.sundsvall.operaton.workers.framework.NonRetryableTaskException;
import se.sundsvall.operaton.workers.framework.annotation.TopicWorker;

import static se.sundsvall.dept44.util.LogUtils.sanitizeForLogging;

/** Records a remiss on an errand in RtjManagement. Sending it to the authority is another worker's job. */
@Component
@TopicWorker(
	topic = "rtj-create-remiss",
	description = "Records a remiss on an errand in RtjManagement (e.g. yttrande from polis before an LBE permit). With daysToAnswer it gets a last day to answer.",
	inputVariables = {
		AbstractTopicWorker.VAR_MUNICIPALITY_ID,
		RtjCreateRemissWorker.VAR_NAMESPACE,
		RtjCreateRemissWorker.VAR_ERRAND_ID,
		RtjCreateRemissWorker.VAR_INSTANS,
		RtjCreateRemissWorker.VAR_RECIPIENT,
		RtjCreateRemissWorker.VAR_DAYS_TO_ANSWER
	},
	outputVariables = {
		RtjCreateRemissWorker.VAR_REMISS_ID,
		RtjCreateRemissWorker.VAR_DUE_AT
	})
public class RtjCreateRemissWorker extends AbstractTopicWorker {

	static final String VAR_NAMESPACE = "namespace";
	static final String VAR_ERRAND_ID = "errandId";
	static final String VAR_INSTANS = "instans";
	static final String VAR_RECIPIENT = "recipient";
	static final String VAR_DAYS_TO_ANSWER = "daysToAnswer";
	static final String VAR_REMISS_ID = "remissId";
	static final String VAR_DUE_AT = "dueAt";

	private static final Logger LOG = LoggerFactory.getLogger(RtjCreateRemissWorker.class);

	private final RtjManagementClient rtjManagementClient;

	public RtjCreateRemissWorker(final ExternalTaskService externalTaskService, final RtjManagementClient rtjManagementClient) {
		super(externalTaskService);
		this.rtjManagementClient = rtjManagementClient;
	}

	@Dept44Scheduled(cron = "${scheduler.rtj-create-remiss.cron:*/5 * * * * *}", name = "rtj-create-remiss-worker", lockAtMostFor = "PT30S")
	public void execute() {
		processTasks();
	}

	@Override
	protected Map<String, Object> handle(final LockedExternalTask task) {
		final var remiss = new Remiss().instans(requireVariable(task, VAR_INSTANS, String.class));
		optionalVariable(task, VAR_RECIPIENT, String.class).ifPresent(remiss::recipient);
		optionalVariable(task, VAR_DAYS_TO_ANSWER, String.class)
			.map(days -> LocalDate.now(ZoneId.systemDefault()).plusDays(Long.parseLong(days)))
			.ifPresent(remiss::dueAt);

		final var errandId = requireVariable(task, VAR_ERRAND_ID, String.class);
		final var response = rtjManagementClient.createRemiss(
			requireVariable(task, VAR_MUNICIPALITY_ID, String.class),
			requireVariable(task, VAR_NAMESPACE, String.class),
			errandId,
			remiss);

		LOG.info("Remiss (instans {}) created on errand {}", sanitizeForLogging(remiss.getInstans()), sanitizeForLogging(errandId));

		final var output = new HashMap<String, Object>();
		output.put(VAR_REMISS_ID, getId(response));
		output.put(VAR_DUE_AT, Objects.toString(remiss.getDueAt(), null));
		return output;
	}

	/** The id is only in the Location header, as its last segment. */
	private static String getId(final ResponseEntity<Void> response) {
		return Optional.ofNullable(response.getHeaders().getLocation())
			.map(URI::getPath)
			.map(path -> path.substring(path.lastIndexOf('/') + 1))
			.orElseThrow(() -> new NonRetryableTaskException("RtjManagement answered without the id of the remiss"));
	}
}
