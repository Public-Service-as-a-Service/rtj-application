package se.sundsvall.rtjmanagement.types.brandfarligvara.application.api;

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
import se.sundsvall.rtjmanagement.types.brandfarligvara.application.api.model.ApplicantResponsiblePerson;
import se.sundsvall.rtjmanagement.types.brandfarligvara.application.api.model.BrandfarligVaraApplication;
import se.sundsvall.rtjmanagement.types.brandfarligvara.hazardousgoods.api.model.HazardousGoodsProduct;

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

class BrandfarligVaraApplicationResourceTest extends AbstractResourceTest {

	private static final String PATH = "/2281/BRANDFARLIG_VARA/brandfarlig-vara/applications";

	@Test
	void submit() {
		final var errandId = UUID.randomUUID().toString();
		final var application = validApplication();
		final var receivedFiles = new LinkedHashMap<String, String>();
		// Filerna läses under anropet, eftersom servern städar bort dem efteråt.
		when(brandfarligVaraApplicationService.submit(eq("2281"), eq("BRANDFARLIG_VARA"), eq(application), any())).thenAnswer(invocation -> {
			for (final var file : invocation.<List<MultipartFile>>getArgument(3)) {
				receivedFiles.put(file.getOriginalFilename(), new String(file.getBytes()));
			}
			return errandId;
		});

		post(PATH, body(application, "riskutredning.pdf", "situationsplan.pdf"))
			.expectStatus().isCreated()
			.expectHeader().location("/2281/BRANDFARLIG_VARA/errands/" + errandId);

		assertThat(receivedFiles).containsExactly(
			entry("riskutredning.pdf", "innehåll i riskutredning.pdf"),
			entry("situationsplan.pdf", "innehåll i situationsplan.pdf"));
	}

	@Test
	void submitWithoutFiles() {
		post(PATH, body(validApplication()))
			.expectStatus().isBadRequest()
			.expectBody().jsonPath("$.detail").isEqualTo("At least one file (bilaga) is required");

		verifyNoInteractions(brandfarligVaraApplicationService);
	}

	@Test
	void submitWithoutApplication() {
		final var builder = new MultipartBodyBuilder();
		addFile(builder, "riskutredning.pdf");

		post(PATH, builder).expectStatus().isBadRequest();

		verifyNoInteractions(brandfarligVaraApplicationService);
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"/22-81/BRANDFARLIG_VARA/brandfarlig-vara/applications", "/2281/fel.namespace/brandfarlig-vara/applications"
	})
	void submitWithInvalidPath(final String path) {
		post(path, body(validApplication(), "riskutredning.pdf")).expectStatus().isBadRequest();

		verifyNoInteractions(brandfarligVaraApplicationService);
	}

	@ParameterizedTest(name = "{0}: {1}")
	@MethodSource("invalidFields")
	void submitWithInvalidField(final String field, final String reason, final Consumer<BrandfarligVaraApplication> change) {
		final var application = validApplication();
		change.accept(application);

		post(PATH, body(application, "riskutredning.pdf"))
			.expectStatus().isBadRequest()
			.expectBody()
			.jsonPath("$.violations.length()").isEqualTo(1)
			.jsonPath("$.violations[0].field").isEqualTo(field);

		verifyNoInteractions(brandfarligVaraApplicationService);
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
			invalid("verksamhetstyp", "okänt värde", a -> a.setVerksamhetstyp("STORAGE")),
			invalid("anlaggningTyp", "okänt värde", a -> a.setAnlaggningTyp("OLD")),
			invalid("handlingLocationZipCode", "för långt", a -> a.setHandlingLocationZipCode("8".repeat(17))),
			invalid("products", "saknas", a -> a.setProducts(null)),
			invalid("products", "tom lista", a -> a.setProducts(List.of())),
			invalid("products[0].category", "okänt värde", a -> a.getProducts().getFirst().setCategory("1.1")),
			invalid("products[0].category", "saknas", a -> a.getProducts().getFirst().setCategory(null)),
			invalid("products[0].productName", "blankt", a -> a.getProducts().getFirst().setProductName(" ")),
			invalid("products[0].id", "sätts av systemet", a -> a.getProducts().getFirst().setId("eget-id")),
			invalid("products[0].quantityUnit", "okänt värde", a -> a.getProducts().getFirst().setQuantityUnit("STK")),
			invalid("products[0].storageType", "okänt värde", a -> a.getProducts().getFirst().setStorageType("MAGAZINE")),
			invalid("responsiblePersons", "tom lista", a -> a.setResponsiblePersons(List.of())),
			invalid("responsiblePersons[0].personnummer", "för långt", a -> a.getResponsiblePersons().getFirst().setPersonnummer("1".repeat(17))));
	}

	private static Arguments invalid(final String field, final String reason, final Consumer<BrandfarligVaraApplication> change) {
		return arguments(field, reason, change);
	}

	private ResponseSpec post(final String path, final MultipartBodyBuilder builder) {
		return webTestClient.post().uri(path).contentType(MULTIPART_FORM_DATA).bodyValue(builder.build()).exchange();
	}

	private static MultipartBodyBuilder body(final BrandfarligVaraApplication application, final String... fileNames) {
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

	private static BrandfarligVaraApplication validApplication() {
		return BrandfarligVaraApplication.create()
			.withApplicantEmail("kontakt@example.com")
			.withOrganizationNumber("5560000000")
			.withCompanyName("Testbolaget AB")
			.withVerksamhetstyp("RESTAURANT")
			.withAnlaggningTyp("NEW")
			.withProxy(true)
			.withFastighetsbeteckning("Testby 1:23")
			.withHandlingLocationZipCode("85230")
			.withProducts(List.of(HazardousGoodsProduct.create().withCategory("LIQUID").withProductName("Aspen 4").withQuantityUnit("L").withStorageType("CISTERN")))
			.withResponsiblePersons(List.of(ApplicantResponsiblePerson.create()
				.withFirstName("Kim").withLastName("Testsson").withPersonnummer("191212121212")));
	}
}
