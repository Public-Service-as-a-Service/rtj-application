package se.sundsvall.rtjmanagement.meddelanden.service;

import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import se.sundsvall.rtjmanagement.forbund.Forbund;
import se.sundsvall.rtjmanagement.meddelanden.integration.Meddelandeadapter;
import se.sundsvall.rtjmanagement.meddelanden.integration.Utskick;

import static org.springframework.util.StringUtils.hasText;

/**
 * Den enda vägen ut för meddelanden. Utanför produktion byts mottagaren här, innan adaptern tar vid, så att spärren
 * gäller alla adaptrar. Den tänkta mottagaren står kvar i ämnesraden.
 */
@Service
public class MeddelandeService {

	private static final Logger LOG = LoggerFactory.getLogger(MeddelandeService.class);

	private final MeddelandeProperties properties;
	private final Forbund forbund;
	private final Meddelandeadapter adapter;

	MeddelandeService(final List<Meddelandeadapter> adaptrar, final MeddelandeProperties properties, final Forbund forbund) {
		this.properties = properties;
		this.forbund = forbund;
		this.adapter = valj(adaptrar, hasText(properties.adapter()) ? properties.adapter() : forbund.meddelanden());
		LOG.info("Meddelanden skickas med adaptern {}", adapter.namn());
	}

	/**
	 * Skickar e-post med förbundet som avsändare. Kastar ett fel om den inte gick att skicka.
	 *
	 * @return meddelandets id, om adaptern får något
	 */
	public Optional<String> skickaEpost(final String municipalityId, final Epost epost) {
		return adapter.skickaEpost(new Utskick(municipalityId, forbund.namn(), forbund.avsandare(), adressera(epost)));
	}

	private Epost adressera(final Epost epost) {
		// En radbrytning i ämnet skulle kunna lägga till egna rader i e-postens huvud.
		final var amne = epost.amne().replaceAll("\\R+", " ");
		if (properties.riktigaMottagare() || properties.omdirigeraTill().equalsIgnoreCase(epost.mottagare())) {
			return new Epost(epost.mottagare(), amne, epost.text(), epost.bilagor());
		}
		LOG.info("E-posten går till miljöns egen adress i stället för till mottagaren");
		return new Epost(properties.omdirigeraTill(), "[Till %s] %s".formatted(epost.mottagare().replaceAll("\\R+", " "), amne), epost.text(), epost.bilagor());
	}

	private static Meddelandeadapter valj(final List<Meddelandeadapter> adaptrar, final String namn) {
		final var vald = adaptrar.stream().filter(adapter -> adapter.namn().equals(namn)).findFirst()
			.orElseThrow(() -> new IllegalStateException("Meddelanden kan inte skickas med %s. Välj något av %s".formatted(namn,
				adaptrar.stream().map(Meddelandeadapter::namn).sorted().collect(Collectors.joining(", ")))));
		final var fel = vald.fel();
		if (!fel.isEmpty()) {
			throw new IllegalStateException("Meddelanden kan inte skickas med %s: %s".formatted(namn, String.join(", ", fel)));
		}
		return vald;
	}
}
