package se.sundsvall.rtjmanagement.meddelanden.integration.simulerad;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import se.sundsvall.rtjmanagement.meddelanden.integration.Meddelandeadapter;
import se.sundsvall.rtjmanagement.meddelanden.integration.Utskick;
import se.sundsvall.rtjmanagement.meddelanden.service.MeddelandeProperties;

import static se.sundsvall.dept44.util.LogUtils.sanitizeForLogging;

/** Skriver i loggen att e-posten skulle ha skickats. Bara i utveckling, så att ingen tror att något är skickat. */
@Component
class SimuleradAdapter implements Meddelandeadapter {

	private static final Logger LOG = LoggerFactory.getLogger(SimuleradAdapter.class);

	private final boolean utveckling;

	SimuleradAdapter(final MeddelandeProperties properties) {
		this.utveckling = properties.utveckling();
	}

	@Override
	public String namn() {
		return "simulerad";
	}

	@Override
	public List<String> fel() {
		return utveckling ? List.of() : List.of("får bara användas i utveckling");
	}

	@Override
	public Optional<String> skickaEpost(final Utskick utskick) {
		LOG.info("[SIMULERAD] e-post \"{}\" med {} bilagor skickas INTE på riktigt", sanitizeForLogging(utskick.epost().amne()), utskick.epost().bilagor().size());
		return Optional.of("SIMULERAD-" + UUID.randomUUID());
	}
}
