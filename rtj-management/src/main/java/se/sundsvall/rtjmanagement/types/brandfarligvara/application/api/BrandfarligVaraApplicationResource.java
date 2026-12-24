package se.sundsvall.rtjmanagement.types.brandfarligvara.application.api;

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
import java.util.List;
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
import se.sundsvall.rtjmanagement.types.brandfarligvara.application.api.model.BrandfarligVaraApplication;
import se.sundsvall.rtjmanagement.types.brandfarligvara.application.service.BrandfarligVaraApplicationService;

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
@RequestMapping("/{municipalityId}/{namespace}/brandfarlig-vara/applications")
@Tag(name = "Brandfarlig vara — ansökan",
	description = "Skickar in en komplett ansökan om tillstånd för brandfarlig vara i ETT multipart-anrop: JSON-delen `application` + en eller flera `files` (bilagor). Servern skapar errand + details + brandfarliga varor + stakeholders (företag/kontaktperson/föreståndare) + bilagor atomiskt och startar processen sist.")
@ApiResponses(value = {
	@ApiResponse(responseCode = "400", description = "Bad request", content = @Content(mediaType = APPLICATION_PROBLEM_JSON_VALUE, schema = @Schema(oneOf = {
		Problem.class, ConstraintViolationProblem.class
	}))),
	@ApiResponse(responseCode = "500", description = "Internal server error", content = @Content(mediaType = APPLICATION_PROBLEM_JSON_VALUE, schema = @Schema(implementation = Problem.class)))
})
class BrandfarligVaraApplicationResource {

	private static final String FILES_REQUIRED_MESSAGE = "At least one file (bilaga) is required";

	private final BrandfarligVaraApplicationService service;

	BrandfarligVaraApplicationResource(final BrandfarligVaraApplicationService service) {
		this.service = service;
	}

	@PostMapping(consumes = MULTIPART_FORM_DATA_VALUE, produces = ALL_VALUE)
	@Operation(summary = "Skicka in komplett ansökan om tillstånd för brandfarlig vara", responses = {
		@ApiResponse(responseCode = "201", headers = @Header(name = LOCATION, schema = @Schema(type = "string")), description = "Successful operation", useReturnTypeSchema = true)
	})
	ResponseEntity<Void> submitApplication(
		@Parameter(name = "municipalityId", example = "2281") @ValidMunicipalityId @PathVariable final String municipalityId,
		@Parameter(name = "namespace", example = "BRANDFARLIG_VARA") @Pattern(regexp = NAMESPACE_REGEXP, message = NAMESPACE_VALIDATION_MESSAGE) @PathVariable final String namespace,
		@Validated(OnCreate.class) @NotNull @RequestPart("application") final BrandfarligVaraApplication application,
		@RequestPart(value = "files", required = false) final List<MultipartFile> files) {

		ofNullable(files).filter(not(List::isEmpty))
			.orElseThrow(() -> valueOf(BAD_REQUEST, FILES_REQUIRED_MESSAGE));

		final var errandId = service.submit(municipalityId, namespace, application, files);
		return created(fromPath("/{municipalityId}/{namespace}/errands/{errandId}")
			.buildAndExpand(municipalityId, namespace, errandId).toUri())
			.header(CONTENT_TYPE, ALL_VALUE)
			.build();
	}
}
