package se.sundsvall.rtjmanagement.types.brandfarligvara.hazardousgoods.api;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.types.brandfarligvara.hazardousgoods.api.model.HazardousGoodsProduct;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.params.provider.Arguments.arguments;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static org.springframework.http.MediaType.APPLICATION_JSON;

class HazardousGoodsResourceTest extends AbstractResourceTest {

	private static final String ERRAND_ID = UUID.randomUUID().toString();
	private static final String PRODUCT_ID = UUID.randomUUID().toString();
	private static final String PATH = "/2281/BRANDFARLIG_VARA/errands/" + ERRAND_ID + "/hazardous-goods";

	@Test
	void create() {
		final var product = validProduct().withQuantity(new BigDecimal("1500.500")).withQuantityUnit("L").withStorageType("CISTERN").withStorageLocation("INDOOR");
		when(hazardousGoodsService.create("2281", "BRANDFARLIG_VARA", ERRAND_ID, product)).thenReturn(PRODUCT_ID);

		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(product).exchange()
			.expectStatus().isCreated()
			.expectHeader().location(PATH + "/" + PRODUCT_ID);
	}

	@ParameterizedTest(name = "{0}")
	@MethodSource("invalidOnCreate")
	void createWithInvalidField(final String field, final HazardousGoodsProduct product) {
		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(product).exchange()
			.expectStatus().isBadRequest()
			.expectBody()
			.jsonPath("$.violations.length()").isEqualTo(1)
			.jsonPath("$.violations[0].field").value(String.class, value -> assertThat(value).endsWith(field));

		verifyNoInteractions(hazardousGoodsService);
	}

	static Stream<Arguments> invalidOnCreate() {
		return Stream.concat(invalidValues(), Stream.of(
			arguments("id", validProduct().withId(PRODUCT_ID)),
			arguments("category", validProduct().withCategory(null)),
			arguments("productName", validProduct().withProductName(null)),
			arguments("productName", validProduct().withProductName(" ")),
			arguments("created", validProduct().withCreated(OffsetDateTime.parse("2026-01-01T12:00:00Z"))),
			arguments("modified", validProduct().withModified(OffsetDateTime.parse("2026-01-01T12:00:00Z")))));
	}

	static Stream<Arguments> invalidValues() {
		return Stream.of(
			arguments("category", validProduct().withCategory("1.1")),
			arguments("quantityUnit", validProduct().withQuantityUnit("STK")),
			arguments("storageType", validProduct().withStorageType("MAGAZINE")),
			arguments("storageLocation", validProduct().withStorageLocation("ROOF")));
	}

	@Test
	void list() {
		when(hazardousGoodsService.readAll("2281", "BRANDFARLIG_VARA", ERRAND_ID, null))
			.thenReturn(List.of(validProduct().withId(PRODUCT_ID), HazardousGoodsProduct.create().withProductName("Annan vara")));

		webTestClient.get().uri(PATH).exchange()
			.expectStatus().isOk()
			.expectBody()
			.jsonPath("$.length()").isEqualTo(2)
			.jsonPath("$[0].id").isEqualTo(PRODUCT_ID)
			.jsonPath("$[0].category").isEqualTo("LIQUID")
			.jsonPath("$[1].productName").isEqualTo("Annan vara");
	}

	@Test
	void listWithFilter() {
		when(hazardousGoodsService.readAll("2281", "BRANDFARLIG_VARA", ERRAND_ID, "GAS")).thenReturn(List.of(validProduct()));

		webTestClient.get().uri(PATH + "?category=GAS").exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$.length()").isEqualTo(1);
	}

	@Test
	void listWithInvalidFilter() {
		webTestClient.get().uri(PATH + "?category=1.1").exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(hazardousGoodsService);
	}

	@Test
	void read() {
		when(hazardousGoodsService.read("2281", "BRANDFARLIG_VARA", ERRAND_ID, PRODUCT_ID)).thenReturn(validProduct());

		webTestClient.get().uri(PATH + "/" + PRODUCT_ID).exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$.productName").isEqualTo("Aspen 4");
	}

	@Test
	void readNotFound() {
		when(hazardousGoodsService.read("2281", "BRANDFARLIG_VARA", ERRAND_ID, PRODUCT_ID)).thenThrow(Problem.valueOf(NOT_FOUND, "saknas"));

		webTestClient.get().uri(PATH + "/" + PRODUCT_ID).exchange()
			.expectStatus().isNotFound()
			.expectBody().jsonPath("$.detail").isEqualTo("saknas");
	}

	@Test
	void updateWithSingleField() {
		final var patch = HazardousGoodsProduct.create().withQuantity(new BigDecimal("12.5"));

		webTestClient.patch().uri(PATH + "/" + PRODUCT_ID).contentType(APPLICATION_JSON).bodyValue(patch).exchange()
			.expectStatus().isNoContent();

		verify(hazardousGoodsService).update("2281", "BRANDFARLIG_VARA", ERRAND_ID, PRODUCT_ID, patch);
	}

	@ParameterizedTest(name = "{0}")
	@MethodSource("invalidValues")
	void updateWithInvalidField(final String field, final HazardousGoodsProduct patch) {
		webTestClient.patch().uri(PATH + "/" + PRODUCT_ID).contentType(APPLICATION_JSON).bodyValue(patch).exchange()
			.expectStatus().isBadRequest()
			.expectBody().jsonPath("$.violations[0].field").value(String.class, value -> assertThat(value).endsWith(field));

		verifyNoInteractions(hazardousGoodsService);
	}

	@Test
	void delete() {
		webTestClient.delete().uri(PATH + "/" + PRODUCT_ID).exchange()
			.expectStatus().isNoContent();

		verify(hazardousGoodsService).delete("2281", "BRANDFARLIG_VARA", ERRAND_ID, PRODUCT_ID);
	}

	@ParameterizedTest
	@MethodSource("invalidPaths")
	void invalidPathIsRejectedForAllOperations(final String path) {
		webTestClient.post().uri(path).contentType(APPLICATION_JSON).bodyValue(validProduct()).exchange().expectStatus().isBadRequest();
		webTestClient.get().uri(path).exchange().expectStatus().isBadRequest();
		assertProductPathIsRejected(path + "/" + PRODUCT_ID);
	}

	@Test
	void invalidProductIdIsRejectedForAllOperations() {
		assertProductPathIsRejected(PATH + "/fel");
	}

	static Stream<String> invalidPaths() {
		return Stream.of(
			"/22-81/BRANDFARLIG_VARA/errands/" + ERRAND_ID + "/hazardous-goods",
			"/2281/fel.namespace/errands/" + ERRAND_ID + "/hazardous-goods",
			"/2281/BRANDFARLIG_VARA/errands/fel/hazardous-goods");
	}

	private void assertProductPathIsRejected(final String path) {
		webTestClient.get().uri(path).exchange().expectStatus().isBadRequest();
		webTestClient.patch().uri(path).contentType(APPLICATION_JSON).bodyValue(HazardousGoodsProduct.create()).exchange().expectStatus().isBadRequest();
		webTestClient.delete().uri(path).exchange().expectStatus().isBadRequest();

		verifyNoInteractions(hazardousGoodsService);
	}

	private static HazardousGoodsProduct validProduct() {
		return HazardousGoodsProduct.create().withCategory("LIQUID").withProductName("Aspen 4");
	}
}
