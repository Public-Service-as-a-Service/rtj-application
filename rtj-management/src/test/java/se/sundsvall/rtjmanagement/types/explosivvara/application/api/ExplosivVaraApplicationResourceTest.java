package se.sundsvall.rtjmanagement.types.explosivvara.application.api;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.client.MultipartBodyBuilder;
import org.springframework.test.web.reactive.server.WebTestClient.ResponseSpec;
import org.springframework.web.multipart.MultipartFile;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.types.explosivvara.application.api.model.ExplosivApplicantPerson;
import se.sundsvall.rtjmanagement.types.explosivvara.application.api.model.ExplosivVaraApplication;
import se.sundsvall.rtjmanagement.types.explosivvara.explosivgoods.api.model.ExplosivGoodsProduct;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.entry;
import static org.junit.jupiter.params.provider.Arguments.arguments;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.http.MediaType.APPLICATION_PDF;
import static org.springframework.http.MediaType.MULTIPART_FORM_DATA;

class ExplosivVaraApplicationResourceTest extends AbstractResourceTest {

	private static final String PATH = "/2281/EXPLOSIV_VARA/explosiv-vara/applications";

	@Test
	void submit() {
		final var errandId = UUID.randomUUID().toString();
		final var application = validApplication();
		final var receivedFiles = new LinkedHashMap<String, String>();
		// Filerna läses under anropet, eftersom servern städar bort dem efteråt.
		when(explosivVaraApplicationService.submit(eq("2281"), eq("EXPLOSIV_VARA"), eq(application), any())).thenAnswer(invocation -> {
			for (final var file : invocation.<List<MultipartFile>>getArgument(3)) {
				receivedFiles.put(file.getOriginalFilename(), new String(file.getBytes()));
			}
			return errandId;
		});

		post(PATH, body(application, "riskutredning.pdf", "situationsplan.pdf"))
			.expectStatus().isCreated()
			.expectHeader().location("/2281/EXPLOSIV_VARA/errands/" + errandId);

		assertThat(receivedFiles).containsExactly(
			entry("riskutredning.pdf", "innehåll i riskutredning.pdf"),
			entry("situationsplan.pdf", "innehåll i situationsplan.pdf"));
	}

	@Test
	void submitWithoutFiles() {
		post(PATH, body(validApplication()))
			.expectStatus().isBadRequest()
			.expectBody().jsonPath("$.detail").isEqualTo("At least one file (bilaga) is required");

		verifyNoInteractions(explosivVaraApplicationService);
	}

	@Test
	void submitWithoutApplication() {
		final var builder = new MultipartBodyBuilder();
		addFile(builder, "riskutredning.pdf");

		post(PATH, builder).expectStatus().isBadRequest();

		verifyNoInteractions(explosivVaraApplicationService);
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"/22-81/EXPLOSIV_VARA/explosiv-vara/applications", "/2281/fel.namespace/explosiv-vara/applications"
	})
	void submitWithInvalidPath(final String path) {
		post(path, body(validApplication(), "riskutredning.pdf")).expectStatus().isBadRequest();

		verifyNoInteractions(explosivVaraApplicationService);
	}

	@ParameterizedTest(name = "{0}: {1}")
	@MethodSource("invalidFields")
	void submitWithInvalidField(final String field, final String reason, final Consumer<ExplosivVaraApplication> change) {
		final var application = validApplication();
		change.accept(application);

		post(PATH, body(application, "riskutredning.pdf"))
			.expectStatus().isBadRequest()
			.expectBody()
			.jsonPath("$.violations.length()").isEqualTo(1)
			.jsonPath("$.violations[0].field").isEqualTo(field);

		verifyNoInteractions(explosivVaraApplicationService);
	}

	static Stream<Arguments> invalidFields() {
		return Stream.of(
			invalid("applicantEmail", "saknas", a -> a.setApplicantEmail(null)),
			invalid("applicantEmail", "inte en e-postadress", a -> a.setApplicantEmail("inte-en-adress")),
			invalid("organizationNumber", "blankt", a -> a.setOrganizationNumber(" ")),
			invalid("organizationNumber", "för långt", a -> a.setOrganizationNumber("1".repeat(17))),
			invalid("companyName", "saknas", a -> a.setCompanyName(null)),
			invalid("companyName", "för långt", a -> a.setCompanyName("a".repeat(256))),
			invalid("fastighetsbeteckning", "blank", a -> a.setFastighetsbeteckning("")),
			invalid("fastighetsbeteckning", "för lång", a -> a.setFastighetsbeteckning("a".repeat(256))),
			invalid("typAvHantering", "okänt värde", a -> a.setTypAvHantering("RESTAURANT")),
			invalid("anlaggningTyp", "okänt värde", a -> a.setAnlaggningTyp("OLD")),
			invalid("handlingLocationZipCode", "för långt", a -> a.setHandlingLocationZipCode("8".repeat(17))),
			invalid("products", "saknas", a -> a.setProducts(null)),
			invalid("products", "tom lista", a -> a.setProducts(List.of())),
			invalid("products[0].hazardClass", "okänt värde", a -> a.getProducts().getFirst().setHazardClass("LIQUID")),
			invalid("products[0].hazardClass", "saknas", a -> a.getProducts().getFirst().setHazardClass(null)),
			invalid("products[0].productName", "blankt", a -> a.getProducts().getFirst().setProductName(" ")),
			invalid("products[0].id", "sätts av systemet", a -> a.getProducts().getFirst().setId("eget-id")),
			invalid("products[0].quantityUnit", "okänt värde", a -> a.getProducts().getFirst().setQuantityUnit("M3")),
			invalid("products[0].storageType", "okänt värde", a -> a.getProducts().getFirst().setStorageType("PIPELINE")),
			invalid("persons[0].role", "okänd roll", a -> a.getPersons().getFirst().setRole("APPLICANT")),
			invalid("persons[0].role", "saknas", a -> a.getPersons().getFirst().setRole(null)),
			invalid("persons", "tom lista", a -> a.setPersons(List.of())),
			invalid("persons[0].personnummer", "för långt", a -> a.getPersons().getFirst().setPersonnummer("1".repeat(17))));
	}

	private static Arguments invalid(final String field, final String reason, final Consumer<ExplosivVaraApplication> change) {
		return arguments(field, reason, change);
	}

	private ResponseSpec post(final String path, final MultipartBodyBuilder builder) {
		return webTestClient.post().uri(path).contentType(MULTIPART_FORM_DATA).bodyValue(builder.build()).exchange();
	}

	private static MultipartBodyBuilder body(final ExplosivVaraApplication application, final String... fileNames) {
		final var builder = new MultipartBodyBuilder();
		builder.part("application", application, APPLICATION_JSON);
		for (final var fileName : fileNames) {
			addFile(builder, fileName);
		}
		return builder;
	}

	private static void addFile(final MultipartBodyBuilder builder, final String fileName) {
		builder.part("files", ("innehåll i " + fileName).getBytes(), APPLICATION_PDF).filename(fileName);
	}

	private static ExplosivVaraApplication validApplication() {
		return ExplosivVaraApplication.create()
			.withApplicantEmail("kontakt@example.com")
			.withOrganizationNumber("5560000000")
			.withCompanyName("Testbolaget AB")
			.withTypAvHantering("STORAGE")
			.withAnlaggningTyp("NEW")
			.withProxy(true)
			.withFastighetsbeteckning("Testby 1:23")
			.withHandlingLocationZipCode("85230")
			.withProducts(List.of(ExplosivGoodsProduct.create().withHazardClass("1.1").withProductName("Dynamit").withQuantityUnit("KG").withStorageType("MAGAZINE")))
			.withPersons(List.of(ExplosivApplicantPerson.create()
				.withRole("RESPONSIBLE_PERSON")
				.withFirstName("Kim").withLastName("Testsson").withPersonnummer("191212121212")));
	}
}
