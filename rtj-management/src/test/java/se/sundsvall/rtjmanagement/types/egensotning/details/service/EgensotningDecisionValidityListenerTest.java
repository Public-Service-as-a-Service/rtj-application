package se.sundsvall.rtjmanagement.types.egensotning.details.service;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import se.sundsvall.rtjmanagement.forbund.Forbund;
import se.sundsvall.rtjmanagement.forbund.Giltighet;
import se.sundsvall.rtjmanagement.shared.DecisionRecorded;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.EgensotningDetailsRepository;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.model.EgensotningDetailsEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.MEDELPAD;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.PROVFORBUND;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.ERRAND_ID;

@ExtendWith(MockitoExtension.class)
class EgensotningDecisionValidityListenerTest {

	private static final OffsetDateTime DECIDED_AT = OffsetDateTime.parse("2020-12-31T12:00:00Z");

	@Mock
	private EgensotningDetailsRepository repository;

	// Beslutet gäller från beslutsdatumet, även när händelsen körs om långt senare.
	@Test
	void approvalIsValidFromTheDecisionDate() {
		final var details = EgensotningDetailsEntity.create().withReminderSentAt(DECIDED_AT);
		when(repository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(details));

		listener(MEDELPAD).on(event("EGENSOTNING", "APPROVED", DECIDED_AT));

		assertThat(details.getValidFrom()).isEqualTo("2020-12-31");
		assertThat(details.getValidUntil()).isEqualTo("2027-03-01");
		assertThat(details.getReminderSentAt()).isNull();
		verify(repository).save(details);
	}

	@Test
	void validityFollowsTheForbund() {
		final var details = EgensotningDetailsEntity.create();
		when(repository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(details));

		listener(PROVFORBUND).on(event("EGENSOTNING", "APPROVED", DECIDED_AT));

		assertThat(details.getValidUntil()).isEqualTo("2025-01-15");
	}

	@Test
	void usesTodayWhenDecisionDateIsMissing() {
		final var details = EgensotningDetailsEntity.create();
		when(repository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(details));
		final var before = LocalDate.now();

		listener(MEDELPAD).on(event("EGENSOTNING", "APPROVED", null));

		assertThat(details.getValidFrom()).isBetween(before, LocalDate.now());
	}

	@Test
	void zeroYearsGivesNoEndDate() {
		final var details = EgensotningDetailsEntity.create();
		when(repository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(details));

		listener(new Forbund(null, null, null, null, List.of(), new Giltighet(0, 5, 3, List.of()))).on(event("EGENSOTNING", "APPROVED", DECIDED_AT));

		assertThat(details.getValidFrom()).isEqualTo("2020-12-31");
		assertThat(details.getValidUntil()).isNull();
		verify(repository).save(details);
	}

	@Test
	void validityIsNotChangedWhenAlreadySet() {
		final var details = EgensotningDetailsEntity.create().withValidFrom(LocalDate.of(2025, 5, 5));
		when(repository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(details));

		listener(MEDELPAD).on(event("EGENSOTNING", "APPROVED", DECIDED_AT));

		assertThat(details.getValidFrom()).isEqualTo("2025-05-05");
		verify(repository, never()).save(any());
	}

	@Test
	void missingDetailsAreIgnored() {
		listener(MEDELPAD).on(event("EGENSOTNING", "APPROVED", DECIDED_AT));

		verify(repository, never()).save(any());
	}

	@ParameterizedTest
	@CsvSource({
		"EGENSOTNING, REJECTED", "ANNAN_TYP, APPROVED"
	})
	void rejectionsAndOtherErrandTypesAreIgnored(final String typeSlug, final String outcome) {
		listener(MEDELPAD).on(event(typeSlug, outcome, DECIDED_AT));

		verifyNoInteractions(repository);
	}

	private EgensotningDecisionValidityListener listener(final Forbund forbund) {
		return new EgensotningDecisionValidityListener(repository, forbund);
	}

	private static DecisionRecorded event(final String typeSlug, final String outcome, final OffsetDateTime timestamp) {
		return new DecisionRecorded("decision-1", ERRAND_ID, typeSlug, outcome, null, "bsk-1", timestamp);
	}
}
