package se.sundsvall.rtjmanagement.types.egensotning.details.service;

import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.modulith.events.ApplicationModuleListener;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import se.sundsvall.rtjmanagement.attachments.service.AttachmentService;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.shared.DecisionRecorded;
import se.sundsvall.rtjmanagement.stakeholders.service.StakeholderService;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.EgensotningDetailsRepository;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.templating.TemplatingIntegration;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.templating.TemplatingMapper;
import se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.integration.db.SotningsobjektRepository;

import static org.springframework.http.MediaType.APPLICATION_PDF_VALUE;
import static se.sundsvall.rtjmanagement.types.egensotning.configuration.EgensotningModuleConfig.CATEGORY_DECISION;
import static se.sundsvall.rtjmanagement.types.egensotning.configuration.EgensotningModuleConfig.ROLE_APPLICANT;
import static se.sundsvall.rtjmanagement.types.egensotning.configuration.EgensotningModuleConfig.TYPE_SLUG;

/**
 * Renders the formal egensotning beslut as a PDF (via the templating service) and stores it as a
 * DECISION attachment on the errand whenever a decision is recorded.
 *
 * {@code @ApplicationModuleListener} runs asynchronously in a fresh transaction after the decision
 * commits, with the event durably staged in Spring Modulith's outbox in between — so a templating
 * outage can never fail the decision itself. A failure is propagated so that the event is marked as failed
 * and retried by {@code FailedEventRetryScheduler}. The validity period is set separately, by
 * {@link EgensotningDecisionValidityListener}.
 */
@Component
class EgensotningDecisionListener {

	private static final Logger LOG = LoggerFactory.getLogger(EgensotningDecisionListener.class);
	private static final String OUTCOME_APPROVED = "APPROVED";

	private final ErrandRepository errandRepository;
	private final EgensotningDetailsRepository egensotningDetailsRepository;
	private final SotningsobjektRepository sotningsobjektRepository;
	private final StakeholderService stakeholderService;
	private final TemplatingMapper templatingMapper;
	private final TemplatingIntegration templatingIntegration;
	private final AttachmentService attachmentService;

	EgensotningDecisionListener(final ErrandRepository errandRepository, final EgensotningDetailsRepository egensotningDetailsRepository,
		final SotningsobjektRepository sotningsobjektRepository, final StakeholderService stakeholderService,
		final TemplatingMapper templatingMapper, final TemplatingIntegration templatingIntegration, final AttachmentService attachmentService) {
		this.errandRepository = errandRepository;
		this.egensotningDetailsRepository = egensotningDetailsRepository;
		this.sotningsobjektRepository = sotningsobjektRepository;
		this.stakeholderService = stakeholderService;
		this.templatingMapper = templatingMapper;
		this.templatingIntegration = templatingIntegration;
		this.attachmentService = attachmentService;
	}

	@ApplicationModuleListener
	void on(final DecisionRecorded event) {
		if (!TYPE_SLUG.equals(event.typeSlug())) {
			return;
		}
		final var errand = errandRepository.findById(event.errandId()).orElse(null);
		if (errand == null) {
			LOG.warn("Egensotning decision {} references missing errand {} — no decision PDF stored", event.decisionId(), event.errandId());
			return;
		}

		final var details = egensotningDetailsRepository.findByErrandId(event.errandId()).orElse(null);
		// Idempotens: skapa inte ett nytt beslutsdokument om ärendet redan har ett (t.ex. en
		// handläggare har under manuell hantering laddat upp eller justerat ett eget). Den
		// befintliga PDF:en behålls och används för utskicket.
		if (attachmentService.hasAttachmentOfCategory(event.errandId(), CATEGORY_DECISION)) {
			LOG.info("Errand {} already has a decision PDF — keeping the existing one, skipping generation", event.errandId());
			return;
		}

		final var sotningsobjekt = sotningsobjektRepository.findByErrandIdOrderByTypAscFabrikatAsc(event.errandId());
		final var applicant = stakeholderService.readAll(errand.getMunicipalityId(), errand.getNamespace(), event.errandId()).stream()
			.filter(stakeholder -> ROLE_APPLICANT.equals(stakeholder.getRole()))
			.findFirst()
			.orElse(null);

		// Bygg beslutstexten på nytt från aktuella details (ev. handläggar-redigerad motivering) i
		// stället för den lagrade event.description() — så att en motivering som ändrats under manuell
		// granskning slår igenom i beslutsdokumentet. Avslagstexten genereras här i stället för i BPMN.
		final var decisionText = OUTCOME_APPROVED.equals(event.outcome())
			? EgensotningDecisionTextBuilder.buildApprovalDocumentText(details, sotningsobjekt)
			: EgensotningDecisionTextBuilder.buildRejectionDocumentText(details);
		final var request = templatingMapper.toRenderRequest(event, errand, details, sotningsobjekt, applicant, decisionText);
		final var pdf = templatingIntegration.renderPdf(errand.getMunicipalityId(), request);
		final var fileName = "beslut-egensotning-%s.pdf".formatted(
			Optional.ofNullable(errand.getErrandNumber()).filter(StringUtils::hasText).orElse(event.decisionId()));

		attachmentService.createAttachment(errand.getMunicipalityId(), errand.getNamespace(), event.errandId(), pdf, fileName, APPLICATION_PDF_VALUE, CATEGORY_DECISION);
		LOG.info("Stored egensotning decision PDF '{}' on errand {}", fileName, event.errandId());
	}
}
