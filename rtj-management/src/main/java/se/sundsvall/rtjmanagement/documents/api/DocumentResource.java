package se.sundsvall.rtjmanagement.documents.api;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.nio.charset.StandardCharsets;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import se.sundsvall.dept44.common.validators.annotation.ValidMunicipalityId;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.dept44.problem.violations.ConstraintViolationProblem;
import se.sundsvall.rtjmanagement.documents.api.model.RenderRequest;
import se.sundsvall.rtjmanagement.documents.service.DocumentService;
import se.sundsvall.rtjmanagement.documents.service.DocumentTemplate;

import static org.springframework.http.HttpStatus.NOT_FOUND;
import static org.springframework.http.MediaType.APPLICATION_JSON_VALUE;
import static org.springframework.http.MediaType.APPLICATION_PDF;
import static org.springframework.http.MediaType.APPLICATION_PDF_VALUE;
import static org.springframework.http.MediaType.APPLICATION_PROBLEM_JSON_VALUE;
import static org.springframework.http.MediaType.TEXT_HTML;
import static org.springframework.http.MediaType.TEXT_HTML_VALUE;
import static org.springframework.http.ResponseEntity.ok;
import static se.sundsvall.rtjmanagement.Constants.NAMESPACE_REGEXP;
import static se.sundsvall.rtjmanagement.Constants.NAMESPACE_VALIDATION_MESSAGE;

@RestController
@Validated
@RequestMapping("/{municipalityId}/{namespace}/documents")
@Tag(name = "Documents", description = "Skapar beslut och brev från tjänstens egna mallar. Inget sparas.")
@ApiResponses(value = {
	@ApiResponse(responseCode = "400", description = "Bad request", content = @Content(mediaType = APPLICATION_PROBLEM_JSON_VALUE, schema = @Schema(oneOf = {
		Problem.class, ConstraintViolationProblem.class
	}))),
	@ApiResponse(responseCode = "404", description = "Not found", content = @Content(mediaType = APPLICATION_PROBLEM_JSON_VALUE, schema = @Schema(implementation = Problem.class))),
	@ApiResponse(responseCode = "500", description = "Internal server error", content = @Content(mediaType = APPLICATION_PROBLEM_JSON_VALUE, schema = @Schema(implementation = Problem.class)))
})
class DocumentResource {

	private final DocumentService service;

	DocumentResource(final DocumentService service) {
		this.service = service;
	}

	@PostMapping(path = "/pdf", consumes = APPLICATION_JSON_VALUE, produces = {
		APPLICATION_PDF_VALUE, APPLICATION_PROBLEM_JSON_VALUE
	})
	@Operation(summary = "Skapa dokument som PDF", responses = @ApiResponse(responseCode = "200", description = "Successful Operation", content = @Content(mediaType = APPLICATION_PDF_VALUE)))
	ResponseEntity<byte[]> renderPdf(
		@Parameter(name = "municipalityId", description = "Municipality id", example = "2281") @ValidMunicipalityId @PathVariable final String municipalityId,
		@Parameter(name = "namespace", description = "Namespace", example = "EGENSOTNING") @Pattern(regexp = NAMESPACE_REGEXP, message = NAMESPACE_VALIDATION_MESSAGE) @PathVariable final String namespace,
		@Valid @RequestBody final RenderRequest request) {

		return ok().contentType(APPLICATION_PDF).body(service.renderPdf(template(request), request.parameters()));
	}

	@PostMapping(path = "/html", consumes = APPLICATION_JSON_VALUE, produces = {
		TEXT_HTML_VALUE, APPLICATION_PROBLEM_JSON_VALUE
	})
	@Operation(summary = "Skapa dokument som HTML, för förhandsvisning", responses = @ApiResponse(responseCode = "200", description = "Successful Operation", content = @Content(mediaType = TEXT_HTML_VALUE)))
	ResponseEntity<String> renderHtml(
		@Parameter(name = "municipalityId", description = "Municipality id", example = "2281") @ValidMunicipalityId @PathVariable final String municipalityId,
		@Parameter(name = "namespace", description = "Namespace", example = "EGENSOTNING") @Pattern(regexp = NAMESPACE_REGEXP, message = NAMESPACE_VALIDATION_MESSAGE) @PathVariable final String namespace,
		@Valid @RequestBody final RenderRequest request) {

		return ok().contentType(new MediaType(TEXT_HTML, StandardCharsets.UTF_8)).body(service.renderHtml(template(request), request.parameters()));
	}

	private static DocumentTemplate template(final RenderRequest request) {
		return DocumentTemplate.of(request.template())
			.orElseThrow(() -> Problem.valueOf(NOT_FOUND, "Mallen '%s' finns inte".formatted(request.template())));
	}
}
