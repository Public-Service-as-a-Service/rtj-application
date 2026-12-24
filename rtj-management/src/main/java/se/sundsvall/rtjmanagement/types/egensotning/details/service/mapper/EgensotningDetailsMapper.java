package se.sundsvall.rtjmanagement.types.egensotning.details.service.mapper;

import se.sundsvall.rtjmanagement.types.egensotning.details.api.model.EgensotningDetails;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.model.EgensotningDetailsEntity;

import static java.util.Optional.ofNullable;

public final class EgensotningDetailsMapper {

	private EgensotningDetailsMapper() {}

	public static EgensotningDetails toDetails(final EgensotningDetailsEntity entity) {
		return ofNullable(entity)
			.map(e -> EgensotningDetails.create()
				.withPersonnummer(e.getPersonnummer())
				.withFastighetsbeteckning(e.getFastighetsbeteckning())
				.withPropertyAddress(e.getPropertyAddress())
				.withOwnsProperty(e.getOwnsProperty())
				.withOwnershipMotivation(e.getOwnershipMotivation())
				.withAppliesForOtherProperty(e.getAppliesForOtherProperty())
				.withMotivering(e.getMotivering())
				.withBilagaPresent(e.getBilagaPresent())
				.withRegisteredAtProperty(e.getRegisteredAtProperty())
				.withReapplicationOk(e.getReapplicationOk())
				.withLastOutcome(e.getLastOutcome())
				.withManualReviewReason(e.getManualReviewReason())
				.withLastVerifiedAt(e.getLastVerifiedAt())
				.withDocumentsValid(e.getDocumentsValid())
				.withDocumentValidationDetail(e.getDocumentValidationDetail())
				.withDocumentValidatedAt(e.getDocumentValidatedAt())
				.withValidFrom(e.getValidFrom())
				.withValidUntil(e.getValidUntil())
				.withReminderSentAt(e.getReminderSentAt())
				.withRevokedAt(e.getRevokedAt())
				.withRevocationReason(e.getRevocationReason())
				.withCreated(e.getCreated())
				.withModified(e.getModified()))
			.orElse(null);
	}

	/**
	 * Maps only the frontend-supplied fields. The check-result fields are computed and
	 * persisted by the verification step, never set from the API payload.
	 */
	public static EgensotningDetailsEntity toEntity(final EgensotningDetails details, final String errandId) {
		return ofNullable(details)
			.map(d -> EgensotningDetailsEntity.create()
				.withErrandId(errandId)
				.withPersonnummer(d.getPersonnummer())
				.withFastighetsbeteckning(d.getFastighetsbeteckning())
				.withPropertyAddress(d.getPropertyAddress())
				.withOwnsProperty(d.getOwnsProperty())
				.withOwnershipMotivation(d.getOwnershipMotivation())
				.withAppliesForOtherProperty(d.getAppliesForOtherProperty())
				.withMotivering(d.getMotivering()))
			.orElse(null);
	}

	/**
	 * Fields left out of the request are kept, and an explicit {@code null} clears the field —
	 * except personnummer, which can be replaced but never cleared. Computed check-result fields are left untouched (they
	 * are owned by
	 * the verification step).
	 */
	public static EgensotningDetailsEntity applyPatch(final EgensotningDetailsEntity target, final EgensotningDetails patch) {
		if (target == null || patch == null) {
			return target;
		}
		final var explicitNulls = patch.explicitNulls();
		ofNullable(patch.getPersonnummer()).ifPresent(target::setPersonnummer);
		explicitNulls.apply("fastighetsbeteckning", patch.getFastighetsbeteckning(), target::setFastighetsbeteckning);
		explicitNulls.apply("propertyAddress", patch.getPropertyAddress(), target::setPropertyAddress);
		explicitNulls.apply("ownsProperty", patch.getOwnsProperty(), target::setOwnsProperty);
		explicitNulls.apply("ownershipMotivation", patch.getOwnershipMotivation(), target::setOwnershipMotivation);
		explicitNulls.apply("appliesForOtherProperty", patch.getAppliesForOtherProperty(), target::setAppliesForOtherProperty);
		explicitNulls.apply("motivering", patch.getMotivering(), target::setMotivering);
		return target;
	}
}
