package se.sundsvall.operaton.workers.rtjmanagement;

import generated.se.sundsvall.rtjmanagement.EmailRequest;
import java.util.Map;
import java.util.Optional;
import org.operaton.bpm.engine.ExternalTaskService;
import org.operaton.bpm.engine.externaltask.LockedExternalTask;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import se.sundsvall.dept44.scheduling.Dept44Scheduled;
import se.sundsvall.operaton.workers.framework.AbstractTopicWorker;
import se.sundsvall.operaton.workers.framework.annotation.TopicWorker;

import static se.sundsvall.dept44.util.LogUtils.sanitizeForLogging;

/** rtj-management knows how the rescue service sends email, and replaces the recipient outside production. */
@Component
@TopicWorker(
	topic = "send-email",
	description = "Sends an email via RtjManagement, with the rescue service as sender",
	inputVariables = {
		AbstractTopicWorker.VAR_MUNICIPALITY_ID,
		SendEmailWorker.VAR_NAMESPACE,
		SendEmailWorker.VAR_EMAIL_ADDRESS,
		SendEmailWorker.VAR_SUBJECT,
		SendEmailWorker.VAR_MESSAGE
	},
	outputVariables = {
		SendEmailWorker.VAR_MESSAGE_ID
	})
public class SendEmailWorker extends AbstractTopicWorker {

	static final String VAR_NAMESPACE = "namespace";
	static final String VAR_EMAIL_ADDRESS = "emailAddress";
	static final String VAR_SUBJECT = "subject";
	static final String VAR_MESSAGE = "message";
	static final String VAR_MESSAGE_ID = "messageId";

	private static final Logger LOG = LoggerFactory.getLogger(SendEmailWorker.class);
	private static final String UNKNOWN_MESSAGE_ID = "unknown";

	private final RtjManagementClient rtjManagementClient;

	public SendEmailWorker(final ExternalTaskService externalTaskService, final RtjManagementClient rtjManagementClient) {
		super(externalTaskService);
		this.rtjManagementClient = rtjManagementClient;
	}

	@Dept44Scheduled(cron = "${scheduler.send-email.cron:*/5 * * * * *}", name = "send-email-worker", lockAtMostFor = "PT30S")
	public void execute() {
		processTasks();
	}

	@Override
	protected Map<String, Object> handle(final LockedExternalTask task) {
		final var result = rtjManagementClient.sendEmail(
			requireVariable(task, VAR_MUNICIPALITY_ID, String.class),
			requireVariable(task, VAR_NAMESPACE, String.class),
			new EmailRequest()
				.emailAddress(requireVariable(task, VAR_EMAIL_ADDRESS, String.class))
				.subject(requireVariable(task, VAR_SUBJECT, String.class))
				.message(requireVariable(task, VAR_MESSAGE, String.class)));

		final var messageId = Optional.ofNullable(result.getMessageId()).orElse(UNKNOWN_MESSAGE_ID);
		LOG.info("Email sent with messageId {}", sanitizeForLogging(messageId));
		return Map.of(VAR_MESSAGE_ID, messageId);
	}
}
