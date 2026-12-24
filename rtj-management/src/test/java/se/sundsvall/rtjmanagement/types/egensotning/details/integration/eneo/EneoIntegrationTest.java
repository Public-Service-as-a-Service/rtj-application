package se.sundsvall.rtjmanagement.types.egensotning.details.integration.eneo;

import generated.eneo.AskAssistant;
import generated.eneo.AskResponse;
import generated.eneo.FilePublic;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockMultipartFile;
import se.sundsvall.dept44.problem.Problem;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.BAD_GATEWAY;
import static org.springframework.http.HttpStatus.UNAUTHORIZED;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.assertProblem;

@ExtendWith(MockitoExtension.class)
class EneoIntegrationTest {

	private static final UUID ASSISTANT_ID = new UUID(0, 1);
	private static final UUID FILE_ID = new UUID(0, 2);
	private static final MockMultipartFile FILE = new MockMultipartFile("upload_file", new byte[] {
		1
	});

	@Mock
	private EneoClient client;

	@InjectMocks
	private EneoIntegration integration;

	@Test
	void askAssistant() {
		final var request = new AskAssistant().question("Fråga").files(null);
		final var response = new AskResponse().answer("Svar");
		when(client.askAssistant(ASSISTANT_ID, request)).thenReturn(response);

		assertThat(integration.askAssistant(ASSISTANT_ID, request)).isSameAs(response);
	}

	@Test
	void uploadFile() {
		final var uploaded = new FilePublic().id(FILE_ID);
		when(client.uploadFile(FILE)).thenReturn(ResponseEntity.ok(uploaded));

		assertThat(integration.uploadFile(FILE)).isSameAs(uploaded);
	}

	@Test
	void failuresBecomeBadGatewayWithUpstreamCause() {
		final var request = new AskAssistant();
		when(client.askAssistant(ASSISTANT_ID, request)).thenThrow(Problem.valueOf(UNAUTHORIZED, "fel nyckel"));
		when(client.uploadFile(FILE)).thenThrow(new IllegalStateException("timeout"));

		assertProblem(() -> integration.askAssistant(ASSISTANT_ID, request), BAD_GATEWAY, ASSISTANT_ID.toString(), "401", "fel nyckel");
		assertProblem(() -> integration.uploadFile(FILE), BAD_GATEWAY, "IllegalStateException", "timeout");
	}

	@Test
	void failedDeleteIsIgnored() {
		when(client.deleteFile(FILE_ID)).thenThrow(new IllegalStateException("nere"));

		assertThatCode(() -> integration.deleteFile(FILE_ID)).doesNotThrowAnyException();
		verify(client).deleteFile(FILE_ID);
	}
}
