package se.sundsvall.rtjmanagement.types.egensotning.details.service;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.modulith.events.ApplicationModuleListener;
import org.springframework.stereotype.Component;
import se.sundsvall.rtjmanagement.shared.DecisionRecorded;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.EgensotningDetailsRepository;

import static se.sundsvall.rtjmanagement.types.egensotning.configuration.EgensotningModuleConfig.TYPE_SLUG;

/**
 * Sätter giltighetstid på ett godkänt egensotningsbeslut: {@code validFrom} = beslutsdatum och
 * {@code validUntil} = {@code validFrom + N år} (konfigurerbart via {@code egensotning.validity.years},
 * framflyttat till nästa fasta datum). När antalet år är {@code <= 0} gäller beslutet tillsvidare och
 * {@code validUntil} lämnas {@code null}. Avslag får ingen giltighetstid, och en redan satt ändras inte.
 *
 * Skild från {@link EgensotningDecisionListener} så att giltighetstiden sparas i en egen transaktion även
 * när beslutsdokumentet inte kan skapas.
 */
@Component
class EgensotningDecisionValidityListener {

	private static final Logger LOG = LoggerFactory.getLogger(EgensotningDecisionValidityListener.class);

	private static final String OUTCOME_APPROVED = "APPROVED";

	private final EgensotningDetailsRepository egensotningDetailsRepository;
	private final int validityYears;

	EgensotningDecisionValidityListener(final EgensotningDetailsRepository egensotningDetailsRepository,
		@Value("${egensotning.validity.years:6}") final int validityYears) {
		this.egensotningDetailsRepository = egensotningDetailsRepository;
		this.validityYears = validityYears;
	}

	@ApplicationModuleListener
	void on(final DecisionRecorded event) {
		if (!TYPE_SLUG.equals(event.typeSlug()) || !OUTCOME_APPROVED.equals(event.outcome())) {
			return;
		}
		final var details = egensotningDetailsRepository.findByErrandId(event.errandId()).orElse(null);
		if (details == null || details.getValidFrom() != null || details.getValidUntil() != null) {
			return;
		}
		// Beslutsdatum och inte dagens datum: händelsen kan köras om senare.
		final var validFrom = Optional.ofNullable(event.timestamp())
			.map(timestamp -> timestamp.atZoneSameInstant(ZoneId.systemDefault()).toLocalDate())
			.orElseGet(() -> LocalDate.now(ZoneId.systemDefault()));
		details.setValidFrom(validFrom);
		details.setValidUntil(EgensotningValidityCalculator.computeValidUntil(validFrom, validityYears));
		details.setReminderSentAt(null);
		egensotningDetailsRepository.save(details);
		LOG.info("Egensotning decision {} on errand {}: gäller från {} – {}", event.decisionId(), event.errandId(), validFrom,
			Optional.ofNullable(details.getValidUntil()).map(Object::toString).orElse("tillsvidare"));
	}
}
