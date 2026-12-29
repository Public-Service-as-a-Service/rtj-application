package se.sundsvall.rtjmanagement.documents.api;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.http.MediaType;
import se.sundsvall.rtjmanagement.AbstractResourceTest;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.http.MediaType.APPLICATION_PDF;
import static org.springframework.http.MediaType.APPLICATION_PROBLEM_JSON;
import static org.springframework.http.MediaType.TEXT_HTML;
import static se.sundsvall.rtjmanagement.documents.service.DocumentTemplate.EGENSOTNING_BESLUT;
import static se.sundsvall.rtjmanagement.documents.service.DocumentTemplate.TILLSTAND_BESLUT;

class DocumentResourceTest extends AbstractResourceTest {

	private static final String PATH = "/2281/EGENSOTNING/documents";

	@Test
	void pdf() {
		final var pdf = "%PDF-åäö".getBytes();
		when(documentService.renderPdf(TILLSTAND_BESLUT, Map.of("rubrik", "Åtgärd"))).thenReturn(pdf);

		webTestClient.post().uri(PATH + "/pdf").contentType(APPLICATION_JSON).accept(APPLICATION_PDF, APPLICATION_PROBLEM_JSON)
			.bodyValue(Map.of("template", "raddningstjansten-tillstand-beslut", "parameters", Map.of("rubrik", "Åtgärd"))).exchange()
			.expectStatus().isOk()
			.expectHeader().contentType(APPLICATION_PDF)
			.expectBody(byte[].class).isEqualTo(pdf);
	}

	@Test
	void htmlWithoutParameters() {
		when(documentService.renderHtml(EGENSOTNING_BESLUT, Map.of())).thenReturn("<p>Räddningstjänsten</p>");

		webTestClient.post().uri(PATH + "/html").contentType(APPLICATION_JSON).accept(TEXT_HTML, APPLICATION_PROBLEM_JSON)
			.bodyValue(Map.of("template", "egensotning-beslut")).exchange()
			.expectStatus().isOk()
			.expectHeader().contentType(MediaType.parseMediaType("text/html;charset=UTF-8"))
			.expectBody(String.class).isEqualTo("<p>Räddningstjänsten</p>");
	}

	@ParameterizedTest
	@CsvSource({
		"/pdf, application/pdf, _brev, 404", "/html, text/html, ../application, 404", "/pdf, application/pdf, ' ', 400", "/html, text/html, ' ', 400"
	})
	void unknownTemplate(final String format, final String accept, final String template, final int status) {
		webTestClient.post().uri(PATH + format).contentType(APPLICATION_JSON).accept(MediaType.parseMediaType(accept), APPLICATION_PROBLEM_JSON)
			.bodyValue(Map.of("template", template)).exchange()
			.expectStatus().isEqualTo(status)
			.expectBody().jsonPath("$.status").isEqualTo(status);

		verifyNoInteractions(documentService);
	}
}
