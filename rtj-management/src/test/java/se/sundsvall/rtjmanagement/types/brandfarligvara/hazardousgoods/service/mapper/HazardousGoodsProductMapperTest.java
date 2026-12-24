package se.sundsvall.rtjmanagement.types.brandfarligvara.hazardousgoods.service.mapper;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.types.brandfarligvara.hazardousgoods.api.model.HazardousGoodsProduct;
import se.sundsvall.rtjmanagement.types.brandfarligvara.hazardousgoods.integration.db.model.HazardousGoodsProductEntity;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static se.sundsvall.rtjmanagement.types.brandfarligvara.hazardousgoods.service.mapper.HazardousGoodsProductMapper.applyPatch;
import static se.sundsvall.rtjmanagement.types.brandfarligvara.hazardousgoods.service.mapper.HazardousGoodsProductMapper.toEntity;
import static se.sundsvall.rtjmanagement.types.brandfarligvara.hazardousgoods.service.mapper.HazardousGoodsProductMapper.toProduct;
import static se.sundsvall.rtjmanagement.types.brandfarligvara.hazardousgoods.service.mapper.HazardousGoodsProductMapper.toProductList;

class HazardousGoodsProductMapperTest {

	private static final OffsetDateTime CREATED = OffsetDateTime.parse("2026-01-01T12:00:00Z");
	private static final OffsetDateTime MODIFIED = OffsetDateTime.parse("2026-02-01T12:00:00Z");

	@Test
	void entityToProduct() {
		assertThat(toProduct(entity())).isEqualTo(product()).hasNoNullFieldsOrProperties();
	}

	@Test
	void productToEntity() {
		// Id och tidsstämplar sätts av databasen, inte av anroparen.
		assertThat(toEntity(product(), "errand-1"))
			.isEqualTo(entity().withId(null).withCreated(null).withModified(null))
			.hasNoNullFieldsOrPropertiesExcept("id", "created", "modified");
	}

	@Test
	void entitiesToProductsKeepsOrder() {
		assertThat(toProductList(List.of(entity(), entity().withId("product-2")))).containsExactly(product(), product().withId("product-2"));
	}

	@Test
	void patchReplacesAllGivenFields() {
		final var target = HazardousGoodsProductEntity.create().withId("product-1").withErrandId("errand-1").withCreated(CREATED).withModified(MODIFIED)
			.withCategory("GAS").withProductName("Gammalt namn").withQuantity(BigDecimal.ONE).withQuantityUnit("GAMMAL")
			.withFlashPoint(BigDecimal.ONE)
			.withStorageType("BARREL").withStorageLocation("OUTDOOR");

		assertThat(applyPatch(target, product().withId("annat-id"))).isSameAs(target).isEqualTo(entity());
	}

	@Test
	void flashPointIsClearedOnlyByExplicitNull() {
		final var json = JsonMapper.shared();

		assertThat(applyPatch(entity(), json.readValue("{\"flashPoint\": null}", HazardousGoodsProduct.class))).isEqualTo(entity().withFlashPoint(null));
		assertThat(applyPatch(entity(), json.readValue("{\"quantity\": 10}", HazardousGoodsProduct.class))).isEqualTo(entity().withQuantity(BigDecimal.TEN));
		assertThat(json.writeValueAsString(product())).doesNotContain("Given", "hasFlashPoint");
	}

	@Test
	void patchKeepsFieldsThatAreNotGiven() {
		assertThat(applyPatch(entity(), HazardousGoodsProduct.create()
			.withQuantity(BigDecimal.TEN))).isEqualTo(entity().withQuantity(BigDecimal.TEN));
	}

	@Test
	void nullValues() {
		assertThat(toProduct(null)).isNull();
		assertThat(toEntity(null, "errand-1")).isNull();
		assertThat(toProductList(null)).isEmpty();
		assertThat(applyPatch(null, product())).isNull();
		assertThat(applyPatch(entity(), null)).isEqualTo(entity());
	}

	private static HazardousGoodsProduct product() {
		return HazardousGoodsProduct.create()
			.withId("product-1")
			.withCategory("LIQUID")
			.withProductName("Aspen 4")
			.withQuantity(new BigDecimal("1500.000"))
			.withQuantityUnit("L")
			.withStorageType("CISTERN")
			.withStorageLocation("UNDERGROUND")
			.withFlashPoint(new BigDecimal("23.00"))
			.withCreated(CREATED)
			.withModified(MODIFIED);
	}

	private static HazardousGoodsProductEntity entity() {
		return HazardousGoodsProductEntity.create()
			.withId("product-1")
			.withErrandId("errand-1")
			.withCategory("LIQUID")
			.withProductName("Aspen 4")
			.withQuantity(new BigDecimal("1500.000"))
			.withQuantityUnit("L")
			.withStorageType("CISTERN")
			.withStorageLocation("UNDERGROUND")
			.withFlashPoint(new BigDecimal("23.00"))
			.withCreated(CREATED)
			.withModified(MODIFIED);
	}
}
