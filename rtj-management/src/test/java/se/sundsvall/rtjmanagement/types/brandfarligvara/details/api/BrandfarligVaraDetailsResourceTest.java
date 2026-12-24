package se.sundsvall.rtjmanagement.types.brandfarligvara.details.api;

import java.time.OffsetDateTime;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.types.brandfarligvara.details.api.model.BrandfarligVaraDetails;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.params.provider.Arguments.arguments;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static org.springframework.http.MediaType.APPLICATION_JSON;

class BrandfarligVaraDetailsResourceTest extends AbstractResourceTest {

	private static final String ERRAND_ID = UUID.randomUUID().toString();
	private static final String PATH = "/2281/BRANDFARLIG_VARA/errands/" + ERRAND_ID + "/brandfarlig-vara-details";

	@Test
	void upsert() {
		final var details = BrandfarligVaraDetails.create()
			.withVerksamhetstyp("RESTAURANT")
			.withAnlaggningTyp("EXISTING")
			.withProxy(true)
			.withFastighetsbeteckning("Testby 1:23");

		webTestClient.put().uri(PATH).contentType(APPLICATION_JSON).bodyValue(details).exchange()
			.expectStatus().isNoContent();

		verify(brandfarligVaraDetailsService).upsert("2281", "BRANDFARLIG_VARA", ERRAND_ID, details);
	}

	@ParameterizedTest(name = "{0}")
	@MethodSource("invalidDetails")
	void upsertWithInvalidField(final String field, final BrandfarligVaraDetails details) {
		webTestClient.put().uri(PATH).contentType(APPLICATION_JSON).bodyValue(details).exchange()
			.expectStatus().isBadRequest()
			.expectBody()
			.jsonPath("$.violations.length()").isEqualTo(1)
			.jsonPath("$.violations[0].field").value(String.class, value -> assertThat(value).endsWith(field));

		verifyNoInteractions(brandfarligVaraDetailsService);
	}

	static Stream<Arguments> invalidDetails() {
		return Stream.of(
			arguments("verksamhetstyp", BrandfarligVaraDetails.create().withVerksamhetstyp("STORAGE")),
			arguments("anlaggningTyp", BrandfarligVaraDetails.create().withAnlaggningTyp("OLD")),
			arguments("fastighetsbeteckning", BrandfarligVaraDetails.create().withFastighetsbeteckning("a".repeat(256))),
			arguments("handlingLocationZipCode", BrandfarligVaraDetails.create().withHandlingLocationZipCode("8".repeat(17))),
			arguments("created", BrandfarligVaraDetails.create().withCreated(OffsetDateTime.parse("2026-01-01T12:00:00Z"))),
			arguments("modified", BrandfarligVaraDetails.create().withModified(OffsetDateTime.parse("2026-01-01T12:00:00Z"))));
	}

	@Test
	void upsertWithoutBody() {
		webTestClient.put().uri(PATH).contentType(APPLICATION_JSON).exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(brandfarligVaraDetailsService);
	}

	@ParameterizedTest
	@MethodSource("invalidPaths")
	void invalidPathIsRejectedForAllOperations(final String path) {
		webTestClient.put().uri(path).contentType(APPLICATION_JSON).bodyValue(BrandfarligVaraDetails.create()).exchange().expectStatus().isBadRequest();
		webTestClient.get().uri(path).exchange().expectStatus().isBadRequest();
		webTestClient.delete().uri(path).exchange().expectStatus().isBadRequest();

		verifyNoInteractions(brandfarligVaraDetailsService);
	}

	static Stream<String> invalidPaths() {
		return Stream.of(
			"/22-81/BRANDFARLIG_VARA/errands/" + ERRAND_ID + "/brandfarlig-vara-details",
			"/2281/fel.namespace/errands/" + ERRAND_ID + "/brandfarlig-vara-details",
			"/2281/BRANDFARLIG_VARA/errands/fel/brandfarlig-vara-details");
	}

	@Test
	void read() {
		when(brandfarligVaraDetailsService.read("2281", "BRANDFARLIG_VARA", ERRAND_ID))
			.thenReturn(BrandfarligVaraDetails.create().withVerksamhetstyp("RESTAURANT").withProxy(true).withFastighetsbeteckning("Testby 1:23"));

		webTestClient.get().uri(PATH).exchange()
			.expectStatus().isOk()
			.expectBody()
			.jsonPath("$.verksamhetstyp").isEqualTo("RESTAURANT")
			.jsonPath("$.proxy").isEqualTo(true)
			.jsonPath("$.fastighetsbeteckning").isEqualTo("Testby 1:23");
	}

	@Test
	void readNotFound() {
		when(brandfarligVaraDetailsService.read("2281", "BRANDFARLIG_VARA", ERRAND_ID)).thenThrow(Problem.valueOf(NOT_FOUND, "saknas"));

		webTestClient.get().uri(PATH).exchange()
			.expectStatus().isNotFound()
			.expectBody().jsonPath("$.detail").isEqualTo("saknas");
	}

	@Test
	void delete() {
		webTestClient.delete().uri(PATH).exchange()
			.expectStatus().isNoContent();

		verify(brandfarligVaraDetailsService).delete("2281", "BRANDFARLIG_VARA", ERRAND_ID);
	}
}
