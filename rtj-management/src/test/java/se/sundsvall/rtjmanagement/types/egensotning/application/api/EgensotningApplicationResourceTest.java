package se.sundsvall.rtjmanagement.types.egensotning.application.api;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.http.client.MultipartBodyBuilder;
import org.springframework.test.web.reactive.server.WebTestClient.ResponseSpec;
import org.springframework.web.multipart.MultipartFile;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.types.egensotning.application.api.model.EgensotningApplication;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.http.MediaType.APPLICATION_PDF;
import static org.springframework.http.MediaType.MULTIPART_FORM_DATA;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.EMAIL;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.ERRAND_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.FASTIGHET;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.PERSONNUMMER;

class EgensotningApplicationResourceTest extends AbstractResourceTest {

	private static final String PATH = "/2281/EGENSOTNING/egensotning/applications";

	@Test
	void submit() {
		// Filerna finns bara medan anropet pågår, så innehållet läses i mocken.
		final var contents = new ArrayList<String>();
		when(egensotningApplicationService.submit(eq("2281"), eq("EGENSOTNING"), any(), any(), any())).thenAnswer(invocation -> {
			contents.add(new String(invocation.<MultipartFile>getArgument(3).getBytes()));
			contents.add(new String(invocation.<MultipartFile>getArgument(4).getBytes()));
			return ERRAND_ID;
		});

		post(PATH, application(), "brand", "intyg")
			.expectStatus().isCreated()
			.expectHeader().location("/2281/EGENSOTNING/errands/" + ERRAND_ID);

		final var application = ArgumentCaptor.forClass(EgensotningApplication.class);
		verify(egensotningApplicationService).submit(eq("2281"), eq("EGENSOTNING"), application.capture(), any(), any());
		assertThat(application.getValue().getPersonnummer()).isEqualTo(PERSONNUMMER);
		assertThat(application.getValue().getSotningsobjekt()).singleElement().satisfies(objekt -> assertThat(objekt.getTyp()).isEqualTo("Kamin"));
		assertThat(contents).containsExactly("brand", "intyg");
	}

	@ParameterizedTest
	@CsvSource(nullValues = "SAKNAS", value = {
		"SAKNAS,intyg,brandskyddskontroll", "'',intyg,brandskyddskontroll", "brand,SAKNAS,utbildningsintyg", "brand,'',utbildningsintyg"
	})
	void bothAttachmentsAreRequired(final String brandskydd, final String intyg, final String missing) {
		post(PATH, application(), brandskydd, intyg)
			.expectStatus().isBadRequest()
			.expectBody().jsonPath("$.detail").isEqualTo("Attachment part '" + missing + "' is required");

		verifyNoInteractions(egensotningApplicationService);
	}

	@ParameterizedTest
	@CsvSource(nullValues = "SAKNAS", value = {
		"applicantEmail,SAKNAS", "applicantEmail,inte-en-adress", "personnummer,SAKNAS", "personnummer,123", "fastighetsbeteckning,' '", "sotningsobjekt,SAKNAS"
	})
	void invalidApplication(final String field, final String value) {
		final var application = application();
		application.put(field, value);

		post(PATH, application, "brand", "intyg").expectStatus().isBadRequest();

		verifyNoInteractions(egensotningApplicationService);
	}

	@Test
	void atLeastOneSotningsobjektIsRequired() {
		final var application = application();
		application.put("sotningsobjekt", List.of());

		post(PATH, application, "brand", "intyg").expectStatus().isBadRequest();

		verifyNoInteractions(egensotningApplicationService);
	}

	@Test
	void sotningsobjektMustHaveType() {
		final var application = application();
		application.put("sotningsobjekt", List.of(Map.of("fabrikat", "Contura")));

		post(PATH, application, "brand", "intyg")
			.expectStatus().isBadRequest()
			.expectBody().jsonPath("$.violations[0].field").isEqualTo("sotningsobjekt[0].typ");

		verifyNoInteractions(egensotningApplicationService);
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"/1/EGENSOTNING/egensotning/applications", "/2281/fel.namn/egensotning/applications"
	})
	void invalidPath(final String path) {
		post(path, application(), "brand", "intyg").expectStatus().isBadRequest();

		verifyNoInteractions(egensotningApplicationService);
	}

	private static Map<String, Object> application() {
		return new HashMap<>(Map.of(
			"applicantEmail", EMAIL,
			"personnummer", PERSONNUMMER,
			"fastighetsbeteckning", FASTIGHET,
			"sotningsobjekt", List.of(Map.of("typ", "Kamin"))));
	}

	private ResponseSpec post(final String path, final Map<String, Object> application, final String brandskydd, final String intyg) {
		final var body = new MultipartBodyBuilder();
		body.part("application", application, APPLICATION_JSON);
		addFile(body, "brandskyddskontroll", brandskydd);
		addFile(body, "utbildningsintyg", intyg);
		return webTestClient.post().uri(path).contentType(MULTIPART_FORM_DATA).bodyValue(body.build()).exchange();
	}

	private static void addFile(final MultipartBodyBuilder body, final String name, final String content) {
		if (content != null) {
			body.part(name, content.getBytes(), APPLICATION_PDF).filename(name + ".pdf");
		}
	}
}
