package se.sundsvall.rtjmanagement.meddelanden.integration;

import java.util.List;
import java.util.Optional;

/**
 * Ett sätt att skicka meddelanden. Anropas bara av MeddelandeService, som redan har bytt mottagaren utanför
 * produktion.
 */
public interface Meddelandeadapter {

	/** Namnet som skrivs i förbundets fil. */
	String namn();

	/** Det som saknas eller är fel i inställningarna. Kontrolleras vid start, och bara för den adapter som är vald. */
	List<String> fel();

	/** Skickar e-posten och svarar med dess id, om det finns något. Kastar ett fel om den inte gick att skicka. */
	Optional<String> skickaEpost(Utskick utskick);
}
