package se.sundsvall.rtjmanagement.shared;

import java.util.ArrayList;
import java.util.List;
import se.sundsvall.rtjmanagement.forbund.Forbund;

/**
 * Hjälp för beslutstexter som ska rymmas i {@code decision.description}. Bara de delar som varierar i
 * längd kortas (uppräkningar och motivering), så att villkor och överklagandehänvisning alltid finns kvar.
 */
public final class DecisionTexts {

	/** Längden på kolumnen {@code decision.description}. */
	public static final int MAX_DESCRIPTION_LENGTH = 4096;

	private static final String OVERKLAGANDE = "Detta beslut kan överklagas skriftligt till %s inom tre (3) veckor från delgivning; överklagandet skickas till %s.";
	private static final String SEPARATOR = "; ";

	private DecisionTexts() {}

	/**
	 * Överklagandehänvisningen, med länsstyrelsen i fastighetens län. Den står även i mallen {@code egensotning-beslut}.
	 */
	public static String overklagande(final Forbund forbund, final String fastighetsbeteckning) {
		return OVERKLAGANDE.formatted(forbund.lansstyrelseFor(fastighetsbeteckning), forbund.formelltNamn());
	}

	/**
	 * Räknar upp alla poster om de ryms på {@code maxLength} tecken. Annars räknas så många hela poster
	 * som möjligt upp, följt av hur många som återstår, t.ex. "A; B samt ytterligare 3 enligt ansökan".
	 */
	public static String joinWithin(final List<String> items, final int maxLength) {
		final var all = String.join(SEPARATOR, items);
		if (all.length() <= maxLength) {
			return all;
		}
		final var included = new ArrayList<>(items);
		while (included.size() > 1) {
			included.removeLast();
			final var text = String.join(SEPARATOR, included) + " samt ytterligare " + (items.size() - included.size()) + " enligt ansökan";
			if (text.length() <= maxLength) {
				return text;
			}
		}
		return items.size() + " enligt ansökan";
	}
}
