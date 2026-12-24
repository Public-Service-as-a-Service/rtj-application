package se.sundsvall.rtjmanagement.types.explosivvara.explosivgoods.service.mapper;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.types.explosivvara.explosivgoods.api.model.ExplosivGoodsProduct;
import se.sundsvall.rtjmanagement.types.explosivvara.explosivgoods.integration.db.model.ExplosivGoodsProductEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static se.sundsvall.rtjmanagement.types.explosivvara.explosivgoods.service.mapper.ExplosivGoodsProductMapper.applyPatch;
import static se.sundsvall.rtjmanagement.types.explosivvara.explosivgoods.service.mapper.ExplosivGoodsProductMapper.toEntity;
import static se.sundsvall.rtjmanagement.types.explosivvara.explosivgoods.service.mapper.ExplosivGoodsProductMapper.toProduct;
import static se.sundsvall.rtjmanagement.types.explosivvara.explosivgoods.service.mapper.ExplosivGoodsProductMapper.toProductList;

class ExplosivGoodsProductMapperTest {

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
		final var target = ExplosivGoodsProductEntity.create().withId("product-1").withErrandId("errand-1").withCreated(CREATED).withModified(MODIFIED)
			.withHazardClass("1.4").withProductName("Gammalt namn").withQuantity(BigDecimal.ONE).withQuantityUnit("GAMMAL")
			.withStorageType("BARREL").withStorageLocation("OUTDOOR");

		assertThat(applyPatch(target, product().withId("annat-id"))).isSameAs(target).isEqualTo(entity());
	}

	@Test
	void patchKeepsFieldsThatAreNotGiven() {
		assertThat(applyPatch(entity(), ExplosivGoodsProduct.create()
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

	private static ExplosivGoodsProduct product() {
		return ExplosivGoodsProduct.create()
			.withId("product-1")
			.withHazardClass("1.1")
			.withProductName("Dynamit")
			.withQuantity(new BigDecimal("1500.000"))
			.withQuantityUnit("KG")
			.withStorageType("MAGAZINE")
			.withStorageLocation("UNDERGROUND")
			.withCreated(CREATED)
			.withModified(MODIFIED);
	}

	private static ExplosivGoodsProductEntity entity() {
		return ExplosivGoodsProductEntity.create()
			.withId("product-1")
			.withErrandId("errand-1")
			.withHazardClass("1.1")
			.withProductName("Dynamit")
			.withQuantity(new BigDecimal("1500.000"))
			.withQuantityUnit("KG")
			.withStorageType("MAGAZINE")
			.withStorageLocation("UNDERGROUND")
			.withCreated(CREATED)
			.withModified(MODIFIED);
	}
}
