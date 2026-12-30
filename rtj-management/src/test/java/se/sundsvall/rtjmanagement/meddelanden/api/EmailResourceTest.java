package se.sundsvall.rtjmanagement.meddelanden.api;

import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.meddelanden.service.Epost;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.BAD_GATEWAY;
import static org.springframework.http.MediaType.APPLICATION_JSON;

class EmailResourceTest extends AbstractResourceTest {

	private static final String PATH = "/2281/EGENSOTNING/emails";
	private static final Map<String, String> BODY = Map.of("emailAddress", "anna@example.org", "subject", "Beslut", "message", "Text");

	@Test
	void sendsEmail() {
		when(meddelandeService.skickaEpost("2281", new Epost("anna@example.org", "Beslut", "Text"))).thenReturn(Optional.of("id-1"), Optional.empty());

		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(BODY).exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$.messageId").isEqualTo("id-1");
		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(BODY).exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$.messageId").doesNotExist();
	}

	@Test
	void failureIsReported() {
		when(meddelandeService.skickaEpost(any(), any())).thenThrow(Problem.valueOf(BAD_GATEWAY, "nere"));

		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(BODY).exchange()
			.expectStatus().isEqualTo(BAD_GATEWAY)
			.expectBody().jsonPath("$.detail").isEqualTo("nere");
	}

	@ParameterizedTest
	@CsvSource({
		"inte en adress, Beslut, Text", "' ', Beslut, Text", "anna@example.org, ' ', Text", "anna@example.org, Beslut, ' '"
	})
	void incompleteEmailIsRefused(final String emailAddress, final String subject, final String message) {
		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(Map.of("emailAddress", emailAddress, "subject", subject, "message", message)).exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(meddelandeService);
	}
}
