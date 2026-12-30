package se.sundsvall.operaton.workers.rtjmanagement;

import generated.se.sundsvall.rtjmanagement.BrandfarligVaraVerificationResult;
import generated.se.sundsvall.rtjmanagement.CreateNote;
import generated.se.sundsvall.rtjmanagement.Decision;
import generated.se.sundsvall.rtjmanagement.DocumentValidationResult;
import generated.se.sundsvall.rtjmanagement.EgensotningVerificationResult;
import generated.se.sundsvall.rtjmanagement.EmailRequest;
import generated.se.sundsvall.rtjmanagement.EmailResult;
import generated.se.sundsvall.rtjmanagement.Errand;
import generated.se.sundsvall.rtjmanagement.ExplosivVaraVerificationResult;
import generated.se.sundsvall.rtjmanagement.Notification;
import generated.se.sundsvall.rtjmanagement.PatchErrand;
import generated.se.sundsvall.rtjmanagement.Permit;
import generated.se.sundsvall.rtjmanagement.Remiss;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import se.sundsvall.operaton.workers.rtjmanagement.configuration.RtjManagementConfiguration;

import static org.springframework.http.MediaType.APPLICATION_JSON_VALUE;
import static se.sundsvall.operaton.workers.rtjmanagement.configuration.RtjManagementConfiguration.CLIENT_ID;

/**
 * Workers in this module only enrich errands that were created by rtj-management
 * itself — the citizen/admin POSTs to rtj-management, which then auto-starts the
 * BPMN with the errandId already in process variables. There is therefore no
 * {@code createErrand} method here on purpose.
 */
@FeignClient(
	name = CLIENT_ID,
	url = "${integration.rtj-management.url}",
	configuration = RtjManagementConfiguration.class)
@CircuitBreaker(name = CLIENT_ID)
public interface RtjManagementClient {

	@PostMapping(path = "/{municipalityId}/{namespace}/emails", consumes = APPLICATION_JSON_VALUE, produces = APPLICATION_JSON_VALUE)
	EmailResult sendEmail(
		@PathVariable final String municipalityId,
		@PathVariable final String namespace,
		@RequestBody final EmailRequest request);

	@GetMapping(path = "/{municipalityId}/{namespace}/errands/{errandId}", produces = APPLICATION_JSON_VALUE)
	Errand readErrand(
		@PathVariable final String municipalityId,
		@PathVariable final String namespace,
		@PathVariable final String errandId);

	@PatchMapping(path = "/{municipalityId}/{namespace}/errands/{errandId}", consumes = APPLICATION_JSON_VALUE)
	ResponseEntity<Void> updateErrand(
		@PathVariable final String municipalityId,
		@PathVariable final String namespace,
		@PathVariable final String errandId,
		@RequestBody final PatchErrand patchErrand);

	@PostMapping(path = "/{municipalityId}/{namespace}/errands/{errandId}/decisions", consumes = APPLICATION_JSON_VALUE)
	ResponseEntity<Void> createErrandDecision(
		@PathVariable final String municipalityId,
		@PathVariable final String namespace,
		@PathVariable final String errandId,
		@RequestBody final Decision decision);

	@PostMapping(path = "/{municipalityId}/{namespace}/errands/{errandId}/notifications", consumes = APPLICATION_JSON_VALUE)
	ResponseEntity<Void> createNotification(
		@PathVariable final String municipalityId,
		@PathVariable final String namespace,
		@PathVariable final String errandId,
		@RequestBody final Notification notification);

	@PostMapping(path = "/{municipalityId}/{namespace}/errands/{errandId}/notes", consumes = APPLICATION_JSON_VALUE)
	ResponseEntity<Void> createNote(
		@PathVariable final String municipalityId,
		@PathVariable final String namespace,
		@PathVariable final String errandId,
		@RequestBody final CreateNote note);

	@PostMapping(path = "/{municipalityId}/{namespace}/errands/{errandId}/egensotning-details/verify", produces = APPLICATION_JSON_VALUE)
	EgensotningVerificationResult verifyEgensotning(
		@PathVariable final String municipalityId,
		@PathVariable final String namespace,
		@PathVariable final String errandId);

	@PostMapping(path = "/{municipalityId}/{namespace}/errands/{errandId}/egensotning-details/validate-documents", produces = APPLICATION_JSON_VALUE)
	DocumentValidationResult validateDocuments(
		@PathVariable final String municipalityId,
		@PathVariable final String namespace,
		@PathVariable final String errandId);

	@PostMapping(path = "/{municipalityId}/{namespace}/errands/{errandId}/brandfarlig-vara-details/verify", produces = APPLICATION_JSON_VALUE)
	BrandfarligVaraVerificationResult verifyBrandfarligVara(
		@PathVariable final String municipalityId,
		@PathVariable final String namespace,
		@PathVariable final String errandId);

	@PostMapping(path = "/{municipalityId}/{namespace}/errands/{errandId}/explosiv-vara-details/verify", produces = APPLICATION_JSON_VALUE)
	ExplosivVaraVerificationResult verifyExplosivVara(
		@PathVariable final String municipalityId,
		@PathVariable final String namespace,
		@PathVariable final String errandId);

	@PostMapping(path = "/{municipalityId}/{namespace}/errands/{errandId}/permits", consumes = APPLICATION_JSON_VALUE)
	ResponseEntity<Void> createPermit(
		@PathVariable final String municipalityId,
		@PathVariable final String namespace,
		@PathVariable final String errandId,
		@RequestBody final Permit permit);

	@PostMapping(path = "/{municipalityId}/{namespace}/errands/{errandId}/remisser", consumes = APPLICATION_JSON_VALUE)
	ResponseEntity<Void> createRemiss(
		@PathVariable final String municipalityId,
		@PathVariable final String namespace,
		@PathVariable final String errandId,
		@RequestBody final Remiss remiss);

	@GetMapping(path = "/{municipalityId}/{namespace}/errands/{errandId}/remisser/{remissId}", produces = APPLICATION_JSON_VALUE)
	Remiss readRemiss(
		@PathVariable final String municipalityId,
		@PathVariable final String namespace,
		@PathVariable final String errandId,
		@PathVariable final String remissId);

	@PostMapping(path = "/{municipalityId}/{namespace}/errands/{errandId}/permits/revoke")
	ResponseEntity<Void> revokePermits(
		@PathVariable final String municipalityId,
		@PathVariable final String namespace,
		@PathVariable final String errandId);
}
