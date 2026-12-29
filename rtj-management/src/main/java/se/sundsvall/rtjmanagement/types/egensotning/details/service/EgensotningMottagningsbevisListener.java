package se.sundsvall.rtjmanagement.types.egensotning.details.service;

import generated.se.sundsvall.messaging.EmailAttachment;
import generated.se.sundsvall.messaging.EmailRequest;
import java.util.Base64;
import java.util.List;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.modulith.events.ApplicationModuleListener;
import org.springframework.stereotype.Component;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.core.service.event.ErrandAssigned;
import se.sundsvall.rtjmanagement.documents.service.DocumentService;
import se.sundsvall.rtjmanagement.documents.service.DocumentTemplate;
import se.sundsvall.rtjmanagement.forbund.Forbund;
import se.sundsvall.rtjmanagement.stakeholders.service.StakeholderService;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.EgensotningDetailsRepository;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.messaging.MessagingClient;
import se.sundsvall.rtjmanagement.types.egensotning.details.service.mapper.MottagningsbevisMapper;

import static org.springframework.http.MediaType.APPLICATION_PDF_VALUE;
import static org.springframework.util.StringUtils.hasText;
import static se.sundsvall.rtjmanagement.types.egensotning.configuration.EgensotningModuleConfig.ROLE_APPLICANT;
import static se.sundsvall.rtjmanagement.types.egensotning.configuration.EgensotningModuleConfig.STATUS_ONGOING;
import static se.sundsvall.rtjmanagement.types.egensotning.configuration.EgensotningModuleConfig.STATUS_UNDER_MANUAL_REVIEW;
import static se.sundsvall.rtjmanagement.types.egensotning.configuration.EgensotningModuleConfig.TYPE_SLUG;
import static se.sundsvall.rtjmanagement.types.egensotning.configuration.EgensotningModuleConfig.citizenEmailSender;

/**
 * Skickar ett mottagningsbevis till den sökande när en handläggare (BSK) först tilldelas ett
 * egensotningsärende som handläggs manuellt — dvs. när handläggningen påbörjas. Beviset
 * renderas som PDF från mallen {@code egensotning-mottagningsbevis} och bifogas i
 * mejlet via messaging-plattformen.
 *
 * {@code @ApplicationModuleListener} körs asynkront i en egen transaktion efter att tilldelningen
 * committats, med eventet durabelt mellanlagrat i Spring Moduliths outbox — så ett fel i dokumentet eller ett
 * avbrott i messaging kan aldrig fälla själva tilldelningen. Fel får gå vidare, så att händelsen markeras som
 * misslyckad och körs om av {@code FailedEventRetryScheduler}.
 */
@Component
class EgensotningMottagningsbevisListener {

	private static final Logger LOG = LoggerFactory.getLogger(EgensotningMottagningsbevisListener.class);

	private static final Set<String> MANUAL_HANDLING_STATUSES = Set.of(STATUS_UNDER_MANUAL_REVIEW, STATUS_ONGOING);

	private static final String EMAIL_SUBJECT = "Mottagningsbevis – ansökan om egensotning";
	private static final String EMAIL_MESSAGE_TEMPLATE = """
		Hej! Din ansökan om egensotning har tagits emot och handläggningen har påbörjats. Bifogat finns \
		ditt mottagningsbevis. Du kan följa ditt ärende på Mina sidor. Hälsningar, %s.""";
	private static final String ATTACHMENT_NAME = "Mottagningsbevis egensotning.pdf";

	private final ErrandRepository errandRepository;
	private final EgensotningDetailsRepository egensotningDetailsRepository;
	private final StakeholderService stakeholderService;
	private final MottagningsbevisMapper mottagningsbevisMapper;
	private final DocumentService documentService;
	private final MessagingClient messagingClient;
	private final Forbund forbund;

	EgensotningMottagningsbevisListener(final ErrandRepository errandRepository, final EgensotningDetailsRepository egensotningDetailsRepository,
		final StakeholderService stakeholderService, final MottagningsbevisMapper mottagningsbevisMapper,
		final DocumentService documentService, final MessagingClient messagingClient, final Forbund forbund) {
		this.errandRepository = errandRepository;
		this.egensotningDetailsRepository = egensotningDetailsRepository;
		this.stakeholderService = stakeholderService;
		this.mottagningsbevisMapper = mottagningsbevisMapper;
		this.documentService = documentService;
		this.messagingClient = messagingClient;
		this.forbund = forbund;
	}

	@ApplicationModuleListener
	void on(final ErrandAssigned event) {
		// Endast egensotning, och endast vid FÖRSTA tilldelningen (tomt previousAssignee) — en
		// omtilldelning ska inte skicka ett nytt mottagningsbevis.
		if (!TYPE_SLUG.equals(event.typeSlug()) || hasText(event.previousAssignee())) {
			return;
		}
		final var errand = errandRepository.findById(event.errandId()).orElse(null);
		// Beviset skickas bara när ärendet faktiskt fallit ut för manuell hantering. Webben sätter
		// ONGOING samtidigt som handläggaren, och det är den statusen som syns här efter commit.
		if (errand == null || !MANUAL_HANDLING_STATUSES.contains(errand.getStatus())) {
			return;
		}
		final var email = errand.getApplicantEmail();
		if (!hasText(email)) {
			LOG.warn("Egensotningsärende {} saknar applicant email — hoppar över mottagningsbevis", event.errandId());
			return;
		}

		final var details = egensotningDetailsRepository.findByErrandId(event.errandId()).orElse(null);
		final var applicant = stakeholderService.readAll(errand.getMunicipalityId(), errand.getNamespace(), event.errandId()).stream()
			.filter(stakeholder -> ROLE_APPLICANT.equals(stakeholder.getRole()))
			.findFirst()
			.orElse(null);

		final var pdf = documentService.renderPdf(DocumentTemplate.EGENSOTNING_MOTTAGNINGSBEVIS,
			mottagningsbevisMapper.toParameters(errand, details, applicant));

		final var attachment = new EmailAttachment()
			.name(ATTACHMENT_NAME)
			.contentType(APPLICATION_PDF_VALUE)
			.content(Base64.getEncoder().encodeToString(pdf));

		messagingClient.sendEmail(errand.getMunicipalityId(), new EmailRequest()
			.emailAddress(email)
			.subject(EMAIL_SUBJECT)
			.message(EMAIL_MESSAGE_TEMPLATE.formatted(forbund.namn()))
			.attachments(List.of(attachment))
			.sender(citizenEmailSender(forbund)));

		LOG.info("Skickade mottagningsbevis för egensotningsärende {} (tilldelat {})", event.errandId(), event.newAssignee());
	}
}
