package se.sundsvall.rtjmanagement.documents.service;

import com.openhtmltopdf.pdfboxout.PdfRendererBuilder;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import java.util.stream.StreamSupport;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.jsoup.Jsoup;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.mockito.Mockito;
import org.springframework.http.HttpStatus;
import se.sundsvall.dept44.problem.ThrowableProblem;
import se.sundsvall.rtjmanagement.forbund.Forbund;
import se.sundsvall.rtjmanagement.forbund.Forbund.Kommun;
import se.sundsvall.rtjmanagement.forbund.Giltighet;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static se.sundsvall.rtjmanagement.documents.service.DocumentTemplate.EGENSOTNING_BESLUT;
import static se.sundsvall.rtjmanagement.documents.service.DocumentTemplate.EGENSOTNING_MOTTAGNINGSBEVIS;
import static se.sundsvall.rtjmanagement.documents.service.DocumentTemplate.TILLSTAND_BESLUT;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.MEDELPAD;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.PROVFORBUND;

/** Fills in the real templates and reads the finished PDF. */
class DocumentServiceTest {

	private static final String PIXEL = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
	private static final Pattern PLACEHOLDER = Pattern.compile("(?:uppgift|avsnitt)\\(\"[^\"]+\", (\\w+)\\)");

	private final DocumentService service = new DocumentService(MEDELPAD);

	@ParameterizedTest
	@EnumSource(DocumentTemplate.class)
	void everyPageIsNumberedAndNoneIsMarkedAsDraft(final DocumentTemplate template) throws IOException {
		final var parameters = Map.<String, Object>of("decisionText", "Rad\n".repeat(120), "motivering", "Rad\n".repeat(120), "applicantAddress", "Rad ".repeat(3000));

		try (var pdf = pdf(template, parameters)) {
			assertThat(pdf.getNumberOfPages()).isGreaterThan(1);
			for (int page = 1; page <= pdf.getNumberOfPages(); page++) {
				final var stripper = new PDFTextStripper();
				stripper.setStartPage(page);
				stripper.setEndPage(page);
				assertThat(stripper.getText(pdf)).contains("Räddningstjänsten Medelpad", "Sida " + page + " av " + pdf.getNumberOfPages()).doesNotContainIgnoringCase("utkast");
			}
		}
		assertThat(service.renderHtml(template, parameters)).doesNotContainIgnoringCase("utkast");
	}

	@ParameterizedTest
	@EnumSource(DocumentTemplate.class)
	void missingValuesLeaveNoTrace(final DocumentTemplate template) throws IOException {
		assertThat(text(template, Map.of())).doesNotContain("null", "{{", "{%");
	}

	/** Dokument från myndigheter ska gå att läsa med skärmläsare: språk, titel och märkt innehåll. */
	@ParameterizedTest
	@EnumSource(DocumentTemplate.class)
	void pdfIsAccessible(final DocumentTemplate template) throws IOException {
		try (var pdf = pdf(template, Map.of("errandNumber", "EGS-1", "rubrik", "Beslut", "diarienummer", "EGS-1"))) {
			assertThat(pdf.getDocumentCatalog().getLanguage()).isEqualTo("sv");
			assertThat(pdf.getDocumentCatalog().getMarkInfo().isMarked()).isTrue();
			assertThat(pdf.getDocumentInformation().getTitle()).contains("EGS-1");
		}
	}

	@Test
	void approvedEgensotning() throws IOException {
		assertThat(text(EGENSOTNING_BESLUT, egensotning(true))).containsSubsequence(
			"Beslut om egen sotning",
			"EGS-2026-0001", "2026-12-31", "Testa Testsson", "19121212-1212", "SUNDSVALL TEST 1:1", "Testgatan 1",
			"Ansökan om egen sotning godkänns.",
			"Sotningsobjekt som omfattas",
			"Kamin", "CTC", "1998", "Ved", "3 m³", "8 veckor",
			"Motivering", "Egen motivering.",
			"3 kap. 4 § andra stycket lagen (2003:778)",
			"Villkor", "sex (6) år",
			"Hur man överklagar", "inom tre (3) veckor",
			"Beslutet är fattat av Hanna Handläggare")
			.doesNotContain("avslås");
	}

	@Test
	void medelpadIsTheSenderAndTheAppealGoesToVasternorrland() throws IOException {
		assertThat(text(EGENSOTNING_BESLUT, egensotning(true)).replaceAll("\\s+", " "))
			.contains("Räddningstjänsten Medelpad Medelpads Räddningstjänstförbund Beslut om egen sotning")
			.contains("Detta beslut kan överklagas skriftligt till Länsstyrelsen i Västernorrlands län inom tre (3) veckor från delgivning. Överklagandet skickas till Medelpads Räddningstjänstförbund.");
	}

	@ParameterizedTest
	@EnumSource(DocumentTemplate.class)
	void otherForbundIsTheSenderOnEveryDocument(final DocumentTemplate template) throws IOException {
		try (var pdf = Loader.loadPDF(new DocumentService(PROVFORBUND).renderPdf(template, Map.of("rubrik", "Beslut")))) {
			assertThat(new PDFTextStripper().getText(pdf))
				.contains("Provbygdens Räddningstjänstförbund", "Räddningstjänsten Provbygden Sida 1 av 1")
				.doesNotContain("Medelpad", "Västernorrland");
		}
	}

	@ParameterizedTest
	@CsvSource({
		"PROVSTAD TESTBY 1:1, Länsstyrelsen i Provlän", "NORRA PROVKÖPING TESTBY 1:1, Länsstyrelsen i Norra Provlän", "TESTBY 1:1, länsstyrelsen i det län där fastigheten ligger", ", länsstyrelsen i det län där fastigheten ligger"
	})
	void appealGoesToTheCountyOfTheProperty(final String fastighet, final String lansstyrelse) {
		final var parameters = new HashMap<String, Object>(Map.of("lansstyrelse", "Fel länsstyrelse", "forbund", "Fel förbund"));
		parameters.put("fastighetsbeteckning", fastighet);

		assertThat(Jsoup.parse(new DocumentService(PROVFORBUND).renderHtml(EGENSOTNING_BESLUT, parameters)).text())
			.contains("överklagas skriftligt till " + lansstyrelse + " inom", "skickas till Provbygdens Räddningstjänstförbund.")
			.doesNotContain("Fel ");
	}

	/** Namnet i sidfoten står i stilmallen, där vissa tecken betyder något annat. */
	@Test
	void specialCharactersInTheNameAreShownInTheFooter() throws IOException {
		final var forbund = new Forbund("Räddning \"Öst\" & Väst", "Förbundet", "a@b.example", "smtp", List.of(new Kommun("Provstad", "Länsstyrelsen")), MEDELPAD.giltighet());

		try (var pdf = Loader.loadPDF(new DocumentService(forbund).renderPdf(TILLSTAND_BESLUT, Map.of()))) {
			assertThat(new PDFTextStripper().getText(pdf)).contains("Räddning \"Öst\" & Väst Sida 1 av 1");
		}
	}

	@Test
	void rejectedEgensotningHasNoConditions() throws IOException {
		assertThat(text(EGENSOTNING_BESLUT, egensotning(false)))
			.contains("Ansökan om egen sotning avslås.", "Sotningsobjekt i ansökan", "Egen motivering.", "Hur man överklagar")
			.doesNotContain("godkänns", "Villkor", "sex (6) år");
	}

	/** Beviset går med vanlig e-post, och sökanden ska inte se vem som handlägger ärendet. */
	@Test
	void receiptLeavesOutPersonnummerAndHandlaggare() throws IOException {
		assertThat(text(EGENSOTNING_MOTTAGNINGSBEVIS, Map.of("applicantName", "Testa Testsson", "applicantAddress", "Hemgatan 2", "applicantCity", "Sundsvall",
			"personnummer", "19121212-1212", "handlaggare", "bsk-1", "errandNumber", "EGS-2026-0001", "date", "2026-12-31", "fastighetsbeteckning", "SUNDSVALL TEST 1:1", "propertyAddress", "Testgatan 1")))
			.containsSubsequence("Testa Testsson", "Hemgatan 2", "Sundsvall", "Mottagningsbevis", "EGS-2026-0001", "2026-12-31", "SUNDSVALL TEST 1:1", "Testgatan 1", "9 § förvaltningslagen (2017:900)")
			.doesNotContain("1212", "bsk-1");
	}

	@Test
	void sharedTemplateShowsOnlyFilledInSections() throws IOException {
		assertThat(text(TILLSTAND_BESLUT, Map.of("rubrik", "Beslut: avslag – brandfarlig vara", "beslut", "Avslag", "villkor", "", "motivering", "Första raden\nAndra raden")))
			.containsSubsequence("Beslut: avslag – brandfarlig vara", "Beslut", "Avslag", "Motivering", "Första raden", "Andra raden")
			.containsPattern("Första raden *\\R")
			.doesNotContain("Villkor", "Lagrum", "Hur man överklagar", "Handläggare");
	}

	@Test
	void sharedTemplateShowsEveryValueItKnows() throws IOException {
		final String source;
		try (var template = getClass().getResourceAsStream("/documents/raddningstjansten-tillstand-beslut.html")) {
			source = new String(template.readAllBytes(), UTF_8);
		}
		final var names = Stream.concat(PLACEHOLDER.matcher(source).results().map(match -> match.group(1)), Stream.of("rubrik", "handlaggare", "kvalitetsgranskare")).toList();
		final var parameters = new LinkedHashMap<String, Object>();
		names.forEach(name -> parameters.put(name, "värde-" + name));

		assertThat(names).hasSizeGreaterThan(35).doesNotHaveDuplicates();
		assertThat(text(TILLSTAND_BESLUT, parameters)).contains(names.stream().map(name -> "värde-" + name).toList());
	}

	@Test
	void valuesAreTextAndNeverMarkup() throws IOException {
		final var value = "<img src=\"https://example.com/x.png\"> & <script>alert(1)</script> {{ rubrik }}";

		final var html = Jsoup.parse(service.renderHtml(TILLSTAND_BESLUT, Map.of("rubrik", value, "motivering", value)));

		assertThat(html.select("img, script")).isEmpty();
		assertThat(html.select("h1").text()).isEqualTo(value);
		assertThat(text(TILLSTAND_BESLUT, Map.of("motivering", value))).contains("<script>alert(1)</script> {{ rubrik }}");
	}

	/** Text som klistras in från andra program kan innehålla styrtecken. De får inte stoppa beslutet. */
	@Test
	void controlCharactersAreRemoved() throws IOException {
		assertThat(text(TILLSTAND_BESLUT, Map.of("motivering", "före\u0000\u000B\u001Fefter Łukasz Đorđević"))).contains("föreefter Łukasz Đorđević");
	}

	@Test
	void onlyEmbeddedImagesAreLoaded() throws Exception {
		final var requests = new AtomicInteger();
		final var server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
		server.createContext("/", exchange -> {
			requests.incrementAndGet();
			exchange.sendResponseHeaders(404, -1);
			exchange.close();
		});
		server.start();
		try {
			assertThat(images("data:image/png;base64," + PIXEL)).isEqualTo(1);
			assertThat(images("http://localhost:" + server.getAddress().getPort() + "/logotyp.png")).isZero();
			assertThat(requests).hasValue(0);
		} finally {
			server.stop(0);
		}
	}

	private static long images(final String source) throws IOException {
		try (var pdf = Loader.loadPDF(DocumentService.toPdf("<html lang=\"sv\"><head><title>Test</title></head><body><img alt=\"Logotyp\" src=\"" + source + "\"></body></html>"))) {
			final var resources = pdf.getPage(0).getResources();
			return StreamSupport.stream(resources.getXObjectNames().spliterator(), false).filter(resources::isImageXObject).count();
		}
	}

	@Test
	void failureIsReportedWithTheTemplateName() {
		try (var builder = Mockito.mockConstruction(PdfRendererBuilder.class, Mockito.withSettings().defaultAnswer(invocation -> {
			if (invocation.getMethod().getName().equals("run")) {
				throw new IOException("fel");
			}
			return invocation.getMock();
		}))) {
			assertThatExceptionOfType(ThrowableProblem.class)
				.isThrownBy(() -> service.renderPdf(TILLSTAND_BESLUT, Map.of()))
				.satisfies(problem -> assertThat(problem.getStatus()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR))
				.withMessageContaining("raddningstjansten-tillstand-beslut");
		}
	}

	private static Map<String, Object> egensotning(final boolean approved) {
		return Map.of("approved", approved, "errandNumber", "EGS-2026-0001", "decisionDate", "2026-12-31", "applicantName", "Testa Testsson", "personnummer", "19121212-1212",
			"fastighetsbeteckning", "SUNDSVALL TEST 1:1", "propertyAddress", "Testgatan 1", "decisionText", "Egen motivering.", "decidedBy", "Hanna Handläggare",
			"sotningsobjekt", List.of(Map.of("typ", "Kamin", "fabrikat", "CTC", "tillverkningsar", "1998", "bransleslag", "Ved", "branslemangd", "3 m³", "sotningsintervallVeckor", "8")));
	}

	private PDDocument pdf(final DocumentTemplate template, final Map<String, Object> parameters) throws IOException {
		return Loader.loadPDF(service.renderPdf(template, parameters));
	}

	private String text(final DocumentTemplate template, final Map<String, Object> parameters) throws IOException {
		try (var pdf = pdf(template, parameters)) {
			return new PDFTextStripper().getText(pdf);
		}
	}

	@Test
	void validityFollowsTheForbund() {
		final var tillsVidare = new Forbund("Namn", "Förbundet", "a@b.example", "smtp", PROVFORBUND.kommuner(), new Giltighet(0, 5, 3, List.of()));
		final var approved = Map.<String, Object>of("approved", true);

		assertThat(Jsoup.parse(new DocumentService(PROVFORBUND).renderHtml(EGENSOTNING_BESLUT, approved)).text()).contains("Medgivandet gäller i fyra (4) år från beslutsdatum");
		assertThat(Jsoup.parse(new DocumentService(tillsVidare).renderHtml(EGENSOTNING_BESLUT, approved)).text()).contains("Medgivandet gäller tills vidare. Det kan").doesNotContain("förnyas");
	}
}
