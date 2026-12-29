package se.sundsvall.rtjmanagement.types.egensotning.application.service;

import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.rtjmanagement.forbund.Forbund;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.lantmateriet.LantmaterietIntegration;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.lantmateriet.model.Registerbeteckningsreferens;

import static org.springframework.http.HttpStatus.BAD_REQUEST;

/**
 * Validerar att en ansökans fastighet ligger i någon av förbundets kommuner (I4). Andra ansökningar avvisas med 400.
 *
 * <p>
 * Slår upp fastighetsbeteckningen mot Lantmäteriets registerbeteckning-API och kontrollerar den
 * <b>kanoniska</b> beteckningens registerområde mot förbundets kommuner. Hittar Lantmäteriet
 * ingen träff (okänd beteckning, eller API-avbrott) faller kontrollen tillbaka på den lokala
 * heuristiken mot den inskickade beteckningen — så ett upstream-avbrott aldrig blockerar inskick,
 * samtidigt som ett bekräftat fel område alltid avvisas.
 * </p>
 */
@Component
public class EgensotningPropertyValidator {

	private static final String WRONG_AREA_MESSAGE = "Fastigheten ligger i fel område — egensotning kan endast sökas för fastigheter i %s";

	private final LantmaterietIntegration lantmaterietIntegration;
	private final Forbund forbund;

	EgensotningPropertyValidator(final LantmaterietIntegration lantmaterietIntegration, final Forbund forbund) {
		this.lantmaterietIntegration = lantmaterietIntegration;
		this.forbund = forbund;
	}

	/**
	 * Throws {@code 400 Bad Request} ("fel område") when the property is outside the municipalities of the förbund.
	 * Uses the canonical beteckning from Lantmäteriet when available, otherwise the submitted value.
	 */
	public void assertValid(final String fastighetsbeteckning) {
		final var beteckningToCheck = lantmaterietIntegration.findReferens(fastighetsbeteckning)
			.map(Registerbeteckningsreferens::beteckning)
			.filter(StringUtils::hasText)
			.orElse(fastighetsbeteckning);

		if (forbund.kommunFor(beteckningToCheck).isEmpty()) {
			throw Problem.valueOf(BAD_REQUEST, WRONG_AREA_MESSAGE.formatted(String.join(", ", forbund.kommunnamn())));
		}
	}
}
