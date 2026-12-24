package se.sundsvall.rtjmanagement.types.explosivvara.details.service.mapper;

import se.sundsvall.rtjmanagement.types.explosivvara.details.api.model.ExplosivVaraDetails;
import se.sundsvall.rtjmanagement.types.explosivvara.details.integration.db.model.ExplosivVaraDetailsEntity;

import static java.util.Optional.ofNullable;

public final class ExplosivVaraDetailsMapper {

	private ExplosivVaraDetailsMapper() {}

	public static ExplosivVaraDetails toDetails(final ExplosivVaraDetailsEntity entity) {
		return ofNullable(entity)
			.map(e -> ExplosivVaraDetails.create()
				.withTypAvHantering(e.getTypAvHantering())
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

	public static ExplosivVaraDetailsEntity toEntity(final ExplosivVaraDetails details, final String errandId) {
		return ofNullable(details)
			.map(d -> ExplosivVaraDetailsEntity.create()
				.withErrandId(errandId)
				.withTypAvHantering(d.getTypAvHantering())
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
	public static ExplosivVaraDetailsEntity applyPatch(final ExplosivVaraDetailsEntity target, final ExplosivVaraDetails patch) {
		if (target == null || patch == null) {
			return target;
		}
		final var explicitNulls = patch.explicitNulls();
		explicitNulls.apply("typAvHantering", patch.getTypAvHantering(), target::setTypAvHantering);
		explicitNulls.apply("anlaggningTyp", patch.getAnlaggningTyp(), target::setAnlaggningTyp);
		target.setProxy(patch.isProxy());
		explicitNulls.apply("fastighetsbeteckning", patch.getFastighetsbeteckning(), target::setFastighetsbeteckning);
		explicitNulls.apply("handlingLocationAddress", patch.getHandlingLocationAddress(), target::setHandlingLocationAddress);
		explicitNulls.apply("handlingLocationZipCode", patch.getHandlingLocationZipCode(), target::setHandlingLocationZipCode);
		explicitNulls.apply("handlingLocationCity", patch.getHandlingLocationCity(), target::setHandlingLocationCity);
		return target;
	}
}
