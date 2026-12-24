package se.sundsvall.rtjmanagement.types.brandfarligvara.details.service.mapper;

import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.types.brandfarligvara.details.api.model.BrandfarligVaraDetails;
import se.sundsvall.rtjmanagement.types.brandfarligvara.details.integration.db.model.BrandfarligVaraDetailsEntity;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static se.sundsvall.rtjmanagement.types.brandfarligvara.details.service.mapper.BrandfarligVaraDetailsMapper.applyPatch;
import static se.sundsvall.rtjmanagement.types.brandfarligvara.details.service.mapper.BrandfarligVaraDetailsMapper.toDetails;
import static se.sundsvall.rtjmanagement.types.brandfarligvara.details.service.mapper.BrandfarligVaraDetailsMapper.toEntity;

class BrandfarligVaraDetailsMapperTest {

	private static final OffsetDateTime CREATED = OffsetDateTime.parse("2026-01-01T12:00:00Z");
	private static final OffsetDateTime MODIFIED = OffsetDateTime.parse("2026-02-01T12:00:00Z");

	@Test
	void entityToDetails() {
		assertThat(toDetails(entity())).isEqualTo(details().withCreated(CREATED).withModified(MODIFIED)).hasNoNullFieldsOrProperties();
	}

	@Test
	void detailsToEntity() {
		// Id och tidsstämplar sätts av databasen, inte av anroparen.
		assertThat(toEntity(details().withCreated(CREATED).withModified(MODIFIED), "errand-1"))
			.isEqualTo(entity().withId(null).withCreated(null).withModified(null))
			.hasNoNullFieldsOrPropertiesExcept("id", "created", "modified");
	}

	@Test
	void patchReplacesAllGivenFields() {
		final var target = BrandfarligVaraDetailsEntity.create().withId(7L).withErrandId("errand-1").withCreated(CREATED).withModified(MODIFIED)
			.withVerksamhetstyp("RETAIL").withAnlaggningTyp("EXISTING").withFastighetsbeteckning("Gammal 1:1")
			.withHandlingLocationAddress("Gamla gatan 1").withHandlingLocationZipCode("00000").withHandlingLocationCity("Gammelstad");

		assertThat(applyPatch(target, details())).isSameAs(target).isEqualTo(entity());
	}

	@Test
	void patchKeepsFieldsThatAreNotGiven() {
		assertThat(applyPatch(entity(), BrandfarligVaraDetails.create().withProxy(true).withHandlingLocationCity("Nystad")))
			.isEqualTo(entity().withHandlingLocationCity("Nystad"));
	}

	@Test
	void explicitNullClearsField() {
		final var request = JsonMapper.shared().readValue("{\"verksamhetstyp\": null, \"anlaggningTyp\": null, \"fastighetsbeteckning\": null, \"handlingLocationAddress\": null, \"handlingLocationZipCode\": null, \"handlingLocationCity\": null}",
			BrandfarligVaraDetails.class);

		assertThat(applyPatch(entity(), request)).isEqualTo(entity()
			.withVerksamhetstyp(null)
			.withAnlaggningTyp(null)
			.withFastighetsbeteckning(null)
			.withHandlingLocationAddress(null)
			.withHandlingLocationZipCode(null)
			.withHandlingLocationCity(null)
			.withProxy(false));
	}

	@Test
	void nullValues() {
		assertThat(toDetails(null)).isNull();
		assertThat(toEntity(null, "errand-1")).isNull();
		assertThat(applyPatch(null, details())).isNull();
		assertThat(applyPatch(entity(), null)).isEqualTo(entity());
	}

	private static BrandfarligVaraDetails details() {
		return BrandfarligVaraDetails.create()
			.withVerksamhetstyp("RESTAURANT")
			.withAnlaggningTyp("NEW")
			.withProxy(true)
			.withFastighetsbeteckning("Testby 1:23")
			.withHandlingLocationAddress("Testgatan 1")
			.withHandlingLocationZipCode("85230")
			.withHandlingLocationCity("Teststad");
	}

	private static BrandfarligVaraDetailsEntity entity() {
		return BrandfarligVaraDetailsEntity.create()
			.withId(7L)
			.withErrandId("errand-1")
			.withVerksamhetstyp("RESTAURANT")
			.withAnlaggningTyp("NEW")
			.withProxy(true)
			.withFastighetsbeteckning("Testby 1:23")
			.withHandlingLocationAddress("Testgatan 1")
			.withHandlingLocationZipCode("85230")
			.withHandlingLocationCity("Teststad")
			.withCreated(CREATED)
			.withModified(MODIFIED);
	}
}
