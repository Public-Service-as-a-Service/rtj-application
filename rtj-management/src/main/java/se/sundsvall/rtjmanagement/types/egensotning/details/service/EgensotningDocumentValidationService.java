package se.sundsvall.rtjmanagement.types.egensotning.details.service;

import generated.eneo.AskAssistant;
import java.io.IOException;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.rtjmanagement.attachments.integration.db.AttachmentRepository;
import se.sundsvall.rtjmanagement.attachments.integration.db.model.AttachmentEntity;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.stakeholders.service.StakeholderService;
import se.sundsvall.rtjmanagement.types.egensotning.configuration.EgensotningModuleConfig;
import se.sundsvall.rtjmanagement.types.egensotning.details.api.model.DocumentValidationResult;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.EgensotningDetailsRepository;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.model.EgensotningDetailsEntity;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.eneo.ByteArrayMultipartFile;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.eneo.EneoIntegration;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.eneo.EneoProperties;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.INTERNAL_SERVER_ERROR;
import static org.springframework.http.HttpStatus.NOT_FOUND;

/**
 * Validates the two egensotning attachments with the Eneo LLM platform. Each document type is sent
 * to its own purpose-built Eneo assistant — the brandskyddskontroll PDF to the brandskyddskontroll
 * assistant, the utbildningsintyg PDF to the egensotning assistant — and each assistant judges
 * whether the document is the right type, valid, and matches the applicant. The identity match uses
 * only the fields each underlag can contain: name + fastighet/adress for the brandskyddskontroll
 * (which carries no personnummer), name + personnummer for the utbildningsintyg (which certifies a
 * person's course and carries no fastighet/adress). The overall verdict is the AND of both.
 *
 * The verdict gates auto-approval. A non-valid, contradictory or unparseable verdict, or an Eneo outage, all
 * resolve to {@code valid=false} (non-blocking) so the BPMN diverts the errand to manual review —
 * the LLM never auto-rejects. The result is persisted on the details row for the handläggare/audit.
 */
@Service
@Transactional
public class EgensotningDocumentValidationService {

	private static final Logger LOG = LoggerFactory.getLogger(EgensotningDocumentValidationService.class);

	private static final JsonMapper JSON = JsonMapper.builder()
		.configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false)
		.build();

	private static final String ERRAND_NOT_FOUND_MESSAGE = "No errand with id '%s' found in namespace '%s' for municipality id '%s'";
	private static final String WRONG_TYPE_MESSAGE = "Errand '%s' has typeSlug '%s'; egensotning document validation requires typeSlug '%s'";

	private static final String UNKNOWN = "(okänt)";
	private static final String DOC_BRANDSKYDDSKONTROLL = "brandskyddskontrollintyg";
	private static final String DOC_UTBILDNINGSINTYG = "utbildningsintyg";
	private static final String REASON_MISSING_DOCUMENTS = "Båda bilagorna (brandskyddskontroll och utbildningsintyg) måste finnas för dokumentvalidering.";
	private static final String REASON_ENEO_UNAVAILABLE = "Kunde inte validera dokumentet mot Eneo — skickas till manuell granskning.";
	private static final String REASON_UNPARSEABLE = "Eneo returnerade ett svar som inte kunde tolkas — skickas till manuell granskning.";

	private static final String REASON_CONTRADICTORY = "Eneos svar är motsägelsefullt eller ofullständigt — skickas till manuell granskning.";

	// Båda dokumentens motiveringar ska tillsammans rymmas i kolumnen document_validation_detail (2048 tecken).
	private static final int MAX_REASON_LENGTH = 1000;

	private final ErrandRepository errandRepository;
	private final EgensotningDetailsRepository detailsRepository;
	private final AttachmentRepository attachmentRepository;
	private final StakeholderService stakeholderService;
	private final EneoIntegration eneoIntegration;
	private final EneoProperties eneoProperties;

	EgensotningDocumentValidationService(final ErrandRepository errandRepository, final EgensotningDetailsRepository detailsRepository,
		final AttachmentRepository attachmentRepository, final StakeholderService stakeholderService,
		final EneoIntegration eneoIntegration, final EneoProperties eneoProperties) {
		this.errandRepository = errandRepository;
		this.detailsRepository = detailsRepository;
		this.attachmentRepository = attachmentRepository;
		this.stakeholderService = stakeholderService;
		this.eneoIntegration = eneoIntegration;
		this.eneoProperties = eneoProperties;
	}

	public DocumentValidationResult validateDocuments(final String municipalityId, final String namespace, final String errandId) {
		assertEgensotningErrand(municipalityId, namespace, errandId);

		final var details = detailsRepository.findByErrandId(errandId).orElse(null);

		final var brandskyddskontroll = findAttachment(errandId, EgensotningModuleConfig.CATEGORY_BRANDSKYDDSKONTROLL);
		final var utbildningsintyg = findAttachment(errandId, EgensotningModuleConfig.CATEGORY_UTBILDNINGSINTYG);
		if (brandskyddskontroll.isEmpty() || utbildningsintyg.isEmpty()) {
			LOG.info("Egensotning errand {} is missing one or both required bilagor; document validation routes to manual review", errandId);
			return persist(details, DocumentValidationResult.create().withValid(false).withReason(REASON_MISSING_DOCUMENTS));
		}

		final var applicantName = resolveApplicantName(municipalityId, namespace, errandId);

		// brandskyddskontroll PDF → brandskyddskontroll assistant; utbildningsintyg PDF → egensotning assistant.
		// The two underlag carry complementary identity fields: the brandskyddskontroll names a fastighet but no
		// personnummer; the utbildningsintyg names a personnummer but no fastighet/adress (it certifies a person's
		// course, not a property). Each is matched only on the fields it can actually contain.
		final var brandResult = validateOne(eneoProperties.assistants().brandskyddskontroll(), DOC_BRANDSKYDDSKONTROLL,
			buildPrompt(DOC_BRANDSKYDDSKONTROLL, applicantName, details, false, true), brandskyddskontroll.get());
		final var utbResult = validateOne(eneoProperties.assistants().egensotning(), DOC_UTBILDNINGSINTYG,
			buildPrompt(DOC_UTBILDNINGSINTYG, applicantName, details, true, false), utbildningsintyg.get());

		return persist(details, combine(brandResult, utbResult));
	}

	private DocumentValidationResult validateOne(final UUID assistantId, final String documentLabel,
		final String prompt, final AttachmentEntity attachment) {
		UUID uploadedFileId = null;
		try {
			final var file = new ByteArrayMultipartFile("upload_file", attachment.getFileName(), attachment.getMimeType(), readBytes(attachment));
			uploadedFileId = eneoIntegration.uploadFile(file).getId();

			final var request = new AskAssistant().question(prompt).files(List.of(uploadedFileId));
			final var answer = eneoIntegration.askAssistant(assistantId, request).getAnswer();

			return parseVerdict(answer);
		} catch (final RuntimeException e) {
			// Eneo unreachable, upstream error or empty response — non-blocking, divert to manual review.
			// The upstream cause is carried into the reason (handläggare-facing audit) for diagnosis.
			LOG.warn("Eneo validation of {} failed", documentLabel, e);
			return DocumentValidationResult.create().withValid(false).withReason(REASON_ENEO_UNAVAILABLE + " [" + e.getMessage() + "]");
		} finally {
			Optional.ofNullable(uploadedFileId).ifPresent(eneoIntegration::deleteFile);
		}
	}

	/**
	 * Combines the two per-document verdicts: valid only if both are valid; each boolean flag ANDed;
	 * reasons concatenated so the handläggare sees both motivations.
	 */
	private static DocumentValidationResult combine(final DocumentValidationResult brand, final DocumentValidationResult utbildning) {
		return DocumentValidationResult.create()
			.withValid(Boolean.TRUE.equals(brand.getValid()) && Boolean.TRUE.equals(utbildning.getValid()))
			.withDocumentTypeOk(Boolean.TRUE.equals(brand.getDocumentTypeOk()) && Boolean.TRUE.equals(utbildning.getDocumentTypeOk()))
			.withIdentityMatch(Boolean.TRUE.equals(brand.getIdentityMatch()) && Boolean.TRUE.equals(utbildning.getIdentityMatch()))
			.withReason("Brandskyddskontroll: %s | Utbildningsintyg: %s".formatted(
				formatReason(brand.getReason()),
				formatReason(utbildning.getReason())));
	}

	private static String formatReason(final String reason) {
		if (reason == null) {
			return "-";
		}
		return reason.length() <= MAX_REASON_LENGTH ? reason : reason.substring(0, MAX_REASON_LENGTH - 1) + "…";
	}

	/**
	 * Parses the LLM answer into a verdict. The assistant is instructed to reply with a single JSON
	 * object; we defensively extract the {@code { ... }} span (in case it is wrapped in prose or code
	 * fences) and fall back to a non-valid verdict if it cannot be parsed.
	 */
	private DocumentValidationResult parseVerdict(final String answer) {
		final var json = extractJsonObject(answer);
		if (json == null) {
			LOG.warn("Eneo answer contained no JSON object; routing to manual review");
			return DocumentValidationResult.create().withValid(false).withReason(REASON_UNPARSEABLE);
		}
		try {
			final var verdict = JSON.readValue(json, Verdict.class);
			// Lita inte på "valid" ensamt: alla tre kontrollerna måste vara uppfyllda.
			final var allChecksOk = Stream.of(verdict.valid(), verdict.documentTypeOk(), verdict.identityMatch()).allMatch(Boolean.TRUE::equals);
			final var contradictory = Boolean.TRUE.equals(verdict.valid()) && !allChecksOk;
			return DocumentValidationResult.create()
				.withValid(allChecksOk)
				.withDocumentTypeOk(verdict.documentTypeOk())
				.withIdentityMatch(verdict.identityMatch())
				.withReason(contradictory ? REASON_CONTRADICTORY + " [" + formatReason(verdict.reason()) + "]" : verdict.reason());
		} catch (final Exception e) {
			LOG.warn("Failed to parse Eneo verdict JSON; routing to manual review", e);
			return DocumentValidationResult.create().withValid(false).withReason(REASON_UNPARSEABLE);
		}
	}

	private static String extractJsonObject(final String answer) {
		if (answer == null) {
			return null;
		}
		final var start = answer.indexOf('{');
		final var end = answer.lastIndexOf('}');
		if (start >= 0 && end > start) {
			return answer.substring(start, end + 1);
		}
		return null;
	}

	private String resolveApplicantName(final String municipalityId, final String namespace, final String errandId) {
		return stakeholderService.readAll(municipalityId, namespace, errandId).stream()
			.filter(stakeholder -> EgensotningModuleConfig.ROLE_APPLICANT.equals(stakeholder.getRole()))
			.findFirst()
			.map(stakeholder -> (Optional.ofNullable(stakeholder.getFirstName()).orElse("") + " " + Optional.ofNullable(stakeholder.getLastName()).orElse("")).trim())
			.filter(name -> !name.isBlank())
			.orElse(UNKNOWN);
	}

	/**
	 * Builds the per-document Eneo prompt. {@code matchPersonnummer} / {@code matchFastighet} control which
	 * identity fields the assistant is asked to match (and which are supplied in the applicant context) —
	 * each underlag is matched only on the fields it can actually contain. The brandskyddskontroll names a
	 * fastighet but no personnummer; the utbildningsintyg names a personnummer but no fastighet/adress.
	 */
	private String buildPrompt(final String documentLabel, final String applicantName, final EgensotningDetailsEntity details,
		final boolean matchPersonnummer, final boolean matchFastighet) {
		return """
			Validera det bifogade dokumentet i en ansökan om egensotning. Förväntad dokumenttyp: %s.

			Kontrollera att:
			1. Dokumentet är av rätt typ (%s).
			2. Dokumentet är giltigt och fullständigt.
			3. %s

			Sökandens uppgifter:
			%s

			Svara ENDAST med ett JSON-objekt på formen:
			{"valid": boolean, "documentTypeOk": boolean, "identityMatch": boolean, "reason": "kort motivering på svenska"}
			Sätt "valid" till true endast om alla tre kontrollerna är uppfyllda.""".formatted(documentLabel, documentLabel,
			buildIdentityCheck(matchPersonnummer, matchFastighet), buildApplicantContext(applicantName, details, matchPersonnummer, matchFastighet));
	}

	private static String buildIdentityCheck(final boolean matchPersonnummer, final boolean matchFastighet) {
		final var matched = new ArrayList<String>();
		matched.add("namn");
		if (matchPersonnummer) {
			matched.add("personnummer");
		}
		if (matchFastighet) {
			matched.add("fastighet/adress");
		}

		final var absent = new ArrayList<String>();
		if (!matchPersonnummer) {
			absent.add("personnummer");
		}
		if (!matchFastighet) {
			absent.add("fastighet/adress");
		}

		final var check = new StringBuilder("De uppgifter som dokumentet innehåller (")
			.append(String.join(", ", matched))
			.append(") stämmer med sökanden.");
		if (!absent.isEmpty()) {
			final var absentJoined = String.join(" och ", absent);
			check.append(" (Denna dokumenttyp innehåller normalt inte ").append(absentJoined)
				.append(" — kontrollera och bedöm därför inte ").append(absentJoined).append(".)");
		}
		return check.toString();
	}

	private static String buildApplicantContext(final String applicantName, final EgensotningDetailsEntity details,
		final boolean includePersonnummer, final boolean includeFastighet) {
		final var context = new StringBuilder("- Namn: ").append(applicantName);
		if (includePersonnummer) {
			context.append("\n- Personnummer: ").append(Optional.ofNullable(details).map(EgensotningDetailsEntity::getPersonnummer).orElse(UNKNOWN));
		}
		if (!includeFastighet) {
			return context.toString();
		}
		context.append("\n- Fastighet: ").append(Optional.ofNullable(details).map(EgensotningDetailsEntity::getFastighetsbeteckning).orElse(UNKNOWN));
		context.append("\n- Adress: ").append(Optional.ofNullable(details).map(EgensotningDetailsEntity::getPropertyAddress).orElse(UNKNOWN));
		return context.toString();
	}

	private Optional<AttachmentEntity> findAttachment(final String errandId, final String category) {
		return attachmentRepository.findByErrandId(errandId).stream()
			.filter(attachment -> category.equals(attachment.getCategory()))
			.findFirst();
	}

	private static byte[] readBytes(final AttachmentEntity attachment) {
		try (final var stream = attachment.getAttachmentData().getFile().getBinaryStream()) {
			return stream.readAllBytes();
		} catch (final SQLException | IOException e) {
			throw Problem.valueOf(INTERNAL_SERVER_ERROR, "Could not read attachment '%s' content".formatted(attachment.getId()));
		}
	}

	private DocumentValidationResult persist(final EgensotningDetailsEntity details, final DocumentValidationResult result) {
		Optional.ofNullable(details).ifPresent(entity -> {
			entity.setDocumentsValid(result.getValid());
			entity.setDocumentValidationDetail(result.getReason());
			entity.setDocumentValidatedAt(OffsetDateTime.now(ZoneId.systemDefault()));
			detailsRepository.save(entity);
		});
		return result;
	}

	private void assertEgensotningErrand(final String municipalityId, final String namespace, final String errandId) {
		final var errand = errandRepository.findByIdAndNamespaceAndMunicipalityId(errandId, namespace, municipalityId)
			.orElseThrow(() -> Problem.valueOf(NOT_FOUND, ERRAND_NOT_FOUND_MESSAGE.formatted(errandId, namespace, municipalityId)));
		if (!EgensotningModuleConfig.TYPE_SLUG.equals(errand.getTypeSlug())) {
			throw Problem.valueOf(BAD_REQUEST, WRONG_TYPE_MESSAGE.formatted(errandId, errand.getTypeSlug(), EgensotningModuleConfig.TYPE_SLUG));
		}
	}

	private record Verdict(Boolean valid, Boolean documentTypeOk, Boolean identityMatch, String reason) {
	}
}
