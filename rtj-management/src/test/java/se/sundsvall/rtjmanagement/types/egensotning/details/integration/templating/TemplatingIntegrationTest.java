package se.sundsvall.rtjmanagement.types.egensotning.details.integration.templating;

import generated.se.sundsvall.templating.RenderRequest;
import generated.se.sundsvall.templating.RenderResponse;
import java.util.Base64;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.NullSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.BAD_GATEWAY;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.MUNICIPALITY_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.assertProblem;

@ExtendWith(MockitoExtension.class)
class TemplatingIntegrationTest {

	private static final RenderRequest REQUEST = new RenderRequest().identifier("mall");

	@Mock
	private TemplatingClient client;

	@InjectMocks
	private TemplatingIntegration integration;

	@Test
	void pdfIsDecoded() {
		final var pdf = "%PDF-åäö".getBytes();
		when(client.render(MUNICIPALITY_ID, REQUEST)).thenReturn(new RenderResponse().output(Base64.getEncoder().encodeToString(pdf)));

		assertThat(integration.renderPdf(MUNICIPALITY_ID, REQUEST)).isEqualTo(pdf);
	}

	@ParameterizedTest
	@NullSource
	@MethodSource("emptyResponses")
	void emptyResponseIsAnError(final RenderResponse response) {
		when(client.render(MUNICIPALITY_ID, REQUEST)).thenReturn(response);

		assertProblem(() -> integration.renderPdf(MUNICIPALITY_ID, REQUEST), BAD_GATEWAY, MUNICIPALITY_ID);
	}

	static Stream<RenderResponse> emptyResponses() {
		return Stream.of(new RenderResponse(), new RenderResponse().output(" "));
	}
}
