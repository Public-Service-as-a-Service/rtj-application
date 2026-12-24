package se.sundsvall.rtjmanagement.types.egensotning.details.service.mapper;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.types.egensotning.details.api.model.EgensotningDetails;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.model.EgensotningDetailsEntity;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.ERRAND_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.FASTIGHET;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.PERSONNUMMER;

class EgensotningDetailsMapperTest {

	@Test
	void toDetails() {
		assertThat(EgensotningDetailsMapper.toDetails(entity())).isEqualTo(EgensotningDetails.create()
			.withPersonnummer(PERSONNUMMER)
			.withFastighetsbeteckning(FASTIGHET)
			.withPropertyAddress("Testgatan 1")
			.withOwnsProperty(true)
			.withOwnershipMotivation("Ägare")
			.withAppliesForOtherProperty(false)
			.withMotivering("Motivering")
			.withBilagaPresent(true)
			.withRegisteredAtProperty(false)
			.withReapplicationOk(true)
			.withLastOutcome("NEEDS_MANUAL_REVIEW")
			.withManualReviewReason("NOT_REGISTERED")
			.withLastVerifiedAt(day(1))
			.withDocumentsValid(true)
			.withDocumentValidationDetail("Ok")
			.withDocumentValidatedAt(day(2))
			.withValidFrom(LocalDate.of(2026, 1, 3))
			.withValidUntil(LocalDate.of(2032, 3, 1))
			.withReminderSentAt(day(4))
			.withRevokedAt(day(5))
			.withRevocationReason("BSK_FAILED")
			.withCreated(day(6))
			.withModified(day(7)));
	}

	@Test
	void toEntityIgnoresFieldsOwnedByTheSystem() {
		final var details = EgensotningDetailsMapper.toDetails(entity());

		assertThat(EgensotningDetailsMapper.toEntity(details, ERRAND_ID)).isEqualTo(EgensotningDetailsEntity.create()
			.withErrandId(ERRAND_ID)
			.withPersonnummer(PERSONNUMMER)
			.withFastighetsbeteckning(FASTIGHET)
			.withPropertyAddress("Testgatan 1")
			.withOwnsProperty(true)
			.withOwnershipMotivation("Ägare")
			.withAppliesForOtherProperty(false)
			.withMotivering("Motivering"));
	}

	@Test
	void applyPatchChangesOnlyApplicationData() {
		final var patch = EgensotningDetails.create()
			.withPersonnummer("190101012383")
			.withFastighetsbeteckning("Timrå Testbyn 2:2")
			.withPropertyAddress("Nygatan 2")
			.withOwnsProperty(false)
			.withOwnershipMotivation("Hyr")
			.withAppliesForOtherProperty(true)
			.withMotivering("Ny")
			.withLastOutcome("AUTO_APPROVE")
			.withRegisteredAtProperty(true)
			.withValidUntil(LocalDate.of(2099, 1, 1));

		assertThat(EgensotningDetailsMapper.applyPatch(entity(), patch)).isEqualTo(entity()
			.withPersonnummer("190101012383")
			.withFastighetsbeteckning("Timrå Testbyn 2:2")
			.withPropertyAddress("Nygatan 2")
			.withOwnsProperty(false)
			.withOwnershipMotivation("Hyr")
			.withAppliesForOtherProperty(true)
			.withMotivering("Ny"));
	}

	@Test
	void applyEmptyPatchChangesNothing() {
		assertThat(EgensotningDetailsMapper.applyPatch(entity(), EgensotningDetails.create())).isEqualTo(entity());
		assertThat(EgensotningDetailsMapper.applyPatch(entity(), null)).isEqualTo(entity());
	}

	@Test
	void explicitNullClearsField() {
		final var request = JsonMapper.shared().readValue("{\"fastighetsbeteckning\": null, \"propertyAddress\": null, \"ownsProperty\": null, \"ownershipMotivation\": null, \"appliesForOtherProperty\": null, \"motivering\": null, \"personnummer\": null}",
			EgensotningDetails.class);

		assertThat(EgensotningDetailsMapper.applyPatch(entity(), request)).isEqualTo(entity()
			.withFastighetsbeteckning(null)
			.withPropertyAddress(null)
			.withOwnsProperty(null)
			.withOwnershipMotivation(null)
			.withAppliesForOtherProperty(null)
			.withMotivering(null));
	}

	@Test
	void nullValues() {
		assertThat(EgensotningDetailsMapper.toDetails(null)).isNull();
		assertThat(EgensotningDetailsMapper.toEntity(null, ERRAND_ID)).isNull();
		assertThat(EgensotningDetailsMapper.applyPatch(null, EgensotningDetails.create())).isNull();
	}

	private static OffsetDateTime day(final int day) {
		return OffsetDateTime.parse("2026-01-0" + day + "T10:00:00Z");
	}

	private static EgensotningDetailsEntity entity() {
		return EgensotningDetailsEntity.create()
			.withErrandId(ERRAND_ID)
			.withPersonnummer(PERSONNUMMER)
			.withFastighetsbeteckning(FASTIGHET)
			.withPropertyAddress("Testgatan 1")
			.withOwnsProperty(true)
			.withOwnershipMotivation("Ägare")
			.withAppliesForOtherProperty(false)
			.withMotivering("Motivering")
			.withBilagaPresent(true)
			.withRegisteredAtProperty(false)
			.withReapplicationOk(true)
			.withLastOutcome("NEEDS_MANUAL_REVIEW")
			.withManualReviewReason("NOT_REGISTERED")
			.withLastVerifiedAt(day(1))
			.withDocumentsValid(true)
			.withDocumentValidationDetail("Ok")
			.withDocumentValidatedAt(day(2))
			.withValidFrom(LocalDate.of(2026, 1, 3))
			.withValidUntil(LocalDate.of(2032, 3, 1))
			.withReminderSentAt(day(4))
			.withRevokedAt(day(5))
			.withRevocationReason("BSK_FAILED")
			.withCreated(day(6))
			.withModified(day(7));
	}
}
