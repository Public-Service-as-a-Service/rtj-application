package se.sundsvall.rtjmanagement.types.egensotning.application.api;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.headers.Header;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import se.sundsvall.dept44.common.validators.annotation.ValidMunicipalityId;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.dept44.problem.violations.ConstraintViolationProblem;
import se.sundsvall.rtjmanagement.core.api.validation.groups.OnCreate;
import se.sundsvall.rtjmanagement.types.egensotning.application.api.model.EgensotningApplication;
import se.sundsvall.rtjmanagement.types.egensotning.application.service.EgensotningApplicationService;

import static java.util.Optional.ofNullable;
import static java.util.function.Predicate.not;
import static org.springframework.http.HttpHeaders.CONTENT_TYPE;
import static org.springframework.http.HttpHeaders.LOCATION;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.MediaType.ALL_VALUE;
import static org.springframework.http.MediaType.APPLICATION_PROBLEM_JSON_VALUE;
import static org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE;
import static org.springframework.http.ResponseEntity.created;
import static org.springframework.web.util.UriComponentsBuilder.fromPath;
import static se.sundsvall.dept44.problem.Problem.valueOf;
import static se.sundsvall.rtjmanagement.Constants.NAMESPACE_REGEXP;
import static se.sundsvall.rtjmanagement.Constants.NAMESPACE_VALIDATION_MESSAGE;

@RestController
@Validated
@RequestMapping("/{municipalityId}/{namespace}/egensotning/applications")
@Tag(name = "Egensotning — ansökan",
	description = "Skickar in en komplett egensotning-ansökan i ETT multipart-anrop: JSON-delen `application` + bilagorna `brandskyddskontroll` och `utbildningsintyg` (en fil var, båda obligatoriska). Servern skapar errand + details + sotningsobjekt + APPLICANT-stakeholder + bilagor atomiskt och startar processen sist.")
@ApiResponses(value = {
	@ApiResponse(responseCode = "400", description = "Bad request", content = @Content(mediaType = APPLICATION_PROBLEM_JSON_VALUE, schema = @Schema(oneOf = {
		Problem.class, ConstraintViolationProblem.class
	}))),
	@ApiResponse(responseCode = "500", description = "Internal server error", content = @Content(mediaType = APPLICATION_PROBLEM_JSON_VALUE, schema = @Schema(implementation = Problem.class)))
})
class EgensotningApplicationResource {

	private static final String BRANDSKYDDSKONTROLL_REQUIRED_MESSAGE = "Attachment part 'brandskyddskontroll' is required";
	private static final String UTBILDNINGSINTYG_REQUIRED_MESSAGE = "Attachment part 'utbildningsintyg' is required";

	private final EgensotningApplicationService service;

	EgensotningApplicationResource(final EgensotningApplicationService service) {
		this.service = service;
	}

	@PostMapping(consumes = MULTIPART_FORM_DATA_VALUE, produces = ALL_VALUE)
	@Operation(summary = "Skicka in komplett egensotning-ansökan", responses = {
		@ApiResponse(responseCode = "201", headers = @Header(name = LOCATION, schema = @Schema(type = "string")), description = "Successful operation", useReturnTypeSchema = true)
	})
	ResponseEntity<Void> submitApplication(
		@Parameter(name = "municipalityId", example = "2281") @ValidMunicipalityId @PathVariable final String municipalityId,
		@Parameter(name = "namespace", example = "EGENSOTNING") @Pattern(regexp = NAMESPACE_REGEXP, message = NAMESPACE_VALIDATION_MESSAGE) @PathVariable final String namespace,
		@Validated(OnCreate.class) @NotNull @RequestPart("application") final EgensotningApplication application,
		@RequestPart(value = "brandskyddskontroll", required = false) final MultipartFile brandskyddskontroll,
		@RequestPart(value = "utbildningsintyg", required = false) final MultipartFile utbildningsintyg) {

		ofNullable(brandskyddskontroll).filter(not(MultipartFile::isEmpty))
			.orElseThrow(() -> valueOf(BAD_REQUEST, BRANDSKYDDSKONTROLL_REQUIRED_MESSAGE));
		ofNullable(utbildningsintyg).filter(not(MultipartFile::isEmpty))
			.orElseThrow(() -> valueOf(BAD_REQUEST, UTBILDNINGSINTYG_REQUIRED_MESSAGE));

		final var errandId = service.submit(municipalityId, namespace, application, brandskyddskontroll, utbildningsintyg);
		return created(fromPath("/{municipalityId}/{namespace}/errands/{errandId}")
			.buildAndExpand(municipalityId, namespace, errandId).toUri())
			.header(CONTENT_TYPE, ALL_VALUE)
			.build();
	}
}
