package se.sundsvall.rtjmanagement.types.brandfarligvara.details.service.mapper;

import se.sundsvall.rtjmanagement.types.brandfarligvara.details.api.model.BrandfarligVaraDetails;
import se.sundsvall.rtjmanagement.types.brandfarligvara.details.integration.db.model.BrandfarligVaraDetailsEntity;

import static java.util.Optional.ofNullable;

public final class BrandfarligVaraDetailsMapper {

	private BrandfarligVaraDetailsMapper() {}

	public static BrandfarligVaraDetails toDetails(final BrandfarligVaraDetailsEntity entity) {
		return ofNullable(entity)
			.map(e -> BrandfarligVaraDetails.create()
				.withVerksamhetstyp(e.getVerksamhetstyp())
				.withAnlaggningTyp(e.getAnlaggningTyp())
				.withProxy(e.isProxy())
				.withFastighetsbeteckning(e.getFastighetsbeteckning())
				.withHandlingLocationAddress(e.getHandlingLocationAddress())
				.withHandlingLocationZipCode(e.getHandlingLocationZipCode())
				.withHandlingLocationCity(e.getHandlingLocationCity())
				.withCreated(e.getCreated())
				.withModified(e.getModified()))
			.orElse(null);
	}

	public static BrandfarligVaraDetailsEntity toEntity(final BrandfarligVaraDetails details, final String errandId) {
		return ofNullable(details)
			.map(d -> BrandfarligVaraDetailsEntity.create()
				.withErrandId(errandId)
				.withVerksamhetstyp(d.getVerksamhetstyp())
				.withAnlaggningTyp(d.getAnlaggningTyp())
				.withProxy(d.isProxy())
				.withFastighetsbeteckning(d.getFastighetsbeteckning())
				.withHandlingLocationAddress(d.getHandlingLocationAddress())
				.withHandlingLocationZipCode(d.getHandlingLocationZipCode())
				.withHandlingLocationCity(d.getHandlingLocationCity()))
			.orElse(null);
	}

	/**
	 * Fields left out of the request are kept, and an explicit {@code null} clears the field.
	 */
	public static BrandfarligVaraDetailsEntity applyPatch(final BrandfarligVaraDetailsEntity target, final BrandfarligVaraDetails patch) {
		if (target == null || patch == null) {
			return target;
		}
		final var explicitNulls = patch.explicitNulls();
		explicitNulls.apply("verksamhetstyp", patch.getVerksamhetstyp(), target::setVerksamhetstyp);
		explicitNulls.apply("anlaggningTyp", patch.getAnlaggningTyp(), target::setAnlaggningTyp);
		target.setProxy(patch.isProxy());
		explicitNulls.apply("fastighetsbeteckning", patch.getFastighetsbeteckning(), target::setFastighetsbeteckning);
		explicitNulls.apply("handlingLocationAddress", patch.getHandlingLocationAddress(), target::setHandlingLocationAddress);
		explicitNulls.apply("handlingLocationZipCode", patch.getHandlingLocationZipCode(), target::setHandlingLocationZipCode);
		explicitNulls.apply("handlingLocationCity", patch.getHandlingLocationCity(), target::setHandlingLocationCity);
		return target;
	}
}
