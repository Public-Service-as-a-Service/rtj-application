package se.sundsvall.rtjmanagement.meddelanden.service;

import org.springframework.boot.context.properties.ConfigurationProperties;

import static org.springframework.util.StringUtils.hasText;

/**
 * Vem som får utskicken i den här miljön. Tjänsten startar inte förrän det är klart: de riktiga mottagarna (produktion)
 * eller en enda egen adress (alla andra miljöer).
 *
 * @param riktigaMottagare sant bara i produktion
 * @param omdirigeraTill   adressen som får all e-post i stället för mottagaren
 * @param utveckling       sant bara i utveckling, där utskick får simuleras och skickas okrypterat
 * @param adapter          ersätter valet i förbundets fil. Går bara att ange i utveckling
 */
@ConfigurationProperties("meddelanden")
public record MeddelandeProperties(boolean riktigaMottagare, String omdirigeraTill, boolean utveckling, String adapter) {

	public MeddelandeProperties {
		if (riktigaMottagare && hasText(omdirigeraTill)) {
			throw new IllegalArgumentException("Produktion skickar till riktiga mottagare, så utskicken får inte samtidigt omdirigeras. Ta bort EPOST_OMDIRIGERAS_TILL.");
		}
		if (!riktigaMottagare && !hasText(omdirigeraTill)) {
			throw new IllegalArgumentException("Ange EPOST_OMDIRIGERAS_TILL. Bara produktion får skicka till riktiga mottagare.");
		}
		if (!utveckling && hasText(adapter)) {
			throw new IllegalArgumentException("Bara utveckling får välja en annan adapter än den i förbundets fil. Ta bort meddelanden.adapter.");
		}
	}
}
