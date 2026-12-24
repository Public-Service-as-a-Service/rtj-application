package se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.service.mapper;

import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.api.model.Sotningsobjekt;
import se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.integration.db.model.SotningsobjektEntity;

import static org.assertj.core.api.Assertions.assertThat;

class SotningsobjektMapperTest {

	private static final OffsetDateTime CREATED = OffsetDateTime.parse("2026-01-01T10:00:00Z");
	private static final OffsetDateTime MODIFIED = OffsetDateTime.parse("2026-01-02T10:00:00Z");

	@Test
	void toSotningsobjekt() {
		assertThat(SotningsobjektMapper.toSotningsobjekt(entity())).isEqualTo(Sotningsobjekt.create()
			.withId("id")
			.withTyp("Värmepanna")
			.withFabrikat("CTC")
			.withTillverkningsar(1998)
			.withBransleslag("Ved")
			.withBranslemangd("12 m³")
			.withSotningsintervallVeckor(8)
			.withCreated(CREATED)
			.withModified(MODIFIED));
	}

	@Test
	void toEntityIgnoresReadOnlyFields() {
		final var entity = SotningsobjektMapper.toEntity(SotningsobjektMapper.toSotningsobjekt(entity()), "annat-ärende");

		assertThat(entity).isEqualTo(entity().withId(null).withErrandId("annat-ärende").withCreated(null).withModified(null));
	}

	@Test
	void applyPatchReplacesAllSuppliedFieldsButNotReadOnlyFields() {
		final var patch = Sotningsobjekt.create()
			.withId("nytt-id")
			.withTyp("Kamin")
			.withFabrikat("Contura")
			.withTillverkningsar(2020)
			.withBransleslag("Pellets")
			.withBranslemangd("3 m³")
			.withSotningsintervallVeckor(52)
			.withCreated(MODIFIED);

		assertThat(SotningsobjektMapper.applyPatch(entity(), patch)).isEqualTo(entity()
			.withTyp("Kamin")
			.withFabrikat("Contura")
			.withTillverkningsar(2020)
			.withBransleslag("Pellets")
			.withBranslemangd("3 m³")
			.withSotningsintervallVeckor(52));
	}

	@Test
	void applyEmptyPatchChangesNothing() {
		assertThat(SotningsobjektMapper.applyPatch(entity(), Sotningsobjekt.create())).isEqualTo(entity());
		assertThat(SotningsobjektMapper.applyPatch(entity(), null)).isEqualTo(entity());
	}

	@Test
	void nullValues() {
		assertThat(SotningsobjektMapper.toSotningsobjekt(null)).isNull();
		assertThat(SotningsobjektMapper.toEntity(null, "id")).isNull();
		assertThat(SotningsobjektMapper.applyPatch(null, Sotningsobjekt.create())).isNull();
		assertThat(SotningsobjektMapper.toSotningsobjektList(null)).isEmpty();
	}

	@Test
	void toListKeepsOrder() {
		assertThat(SotningsobjektMapper.toSotningsobjektList(List.of(entity().withTyp("B"), entity().withTyp("A"))))
			.extracting(Sotningsobjekt::getTyp).containsExactly("B", "A");
	}

	private static SotningsobjektEntity entity() {
		return SotningsobjektEntity.create()
			.withId("id")
			.withErrandId("errand")
			.withTyp("Värmepanna")
			.withFabrikat("CTC")
			.withTillverkningsar(1998)
			.withBransleslag("Ved")
			.withBranslemangd("12 m³")
			.withSotningsintervallVeckor(8)
			.withCreated(CREATED)
			.withModified(MODIFIED);
	}
}
