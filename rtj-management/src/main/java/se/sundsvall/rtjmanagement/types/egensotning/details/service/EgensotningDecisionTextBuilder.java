package se.sundsvall.rtjmanagement.types.egensotning.details.service;

import java.util.List;
import java.util.Optional;
import java.util.StringJoiner;
import org.springframework.util.StringUtils;
import se.sundsvall.rtjmanagement.forbund.Forbund;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.model.EgensotningDetailsEntity;
import se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.integration.db.model.SotningsobjektEntity;

import static se.sundsvall.rtjmanagement.shared.DecisionTexts.MAX_DESCRIPTION_LENGTH;
import static se.sundsvall.rtjmanagement.shared.DecisionTexts.joinWithin;
import static se.sundsvall.rtjmanagement.shared.DecisionTexts.overklagande;

/**
 * Composes the formal egensotning beslutstext from the structured application data — the
 * per-objekt-tabell (sotningsobjekt) plus lagstöd (LSO 3:4), motivering, villkor och
 * överklagandehänvisning. Used as the decision's description so the auto-issued beslut
 * faktiskt listar de objekt det omfattar. Lagstöd, villkor och överklagandehänvisning står även i
 * dokumentmallen {@code egensotning-beslut}. Ändra på båda ställena.
 *
 * Motiveringen kan redigeras av handläggaren ({@code details.motivering}); lämnas den tom
 * används den förifyllda standardmotiveringen. Den läses på nytt vid beslutstillfället (i
 * {@code EgensotningDecisionListener}) så att en motivering som ändrats under manuell
 * granskning slår igenom i beslutsdokumentet.
 */
public final class EgensotningDecisionTextBuilder {

	private static final int MAX_SHORTENED_MOTIVERING_LENGTH = 1500;
	private static final String MOTIVERING_SHORTENED = "… (hela motiveringen finns i beslutsdokumentet).";

	private static final String LAGSTOD = "Beslutet är fattat med stöd av 3 kap. 4 § andra stycket lagen (2003:778) om skydd mot olyckor (LSO).";
	private static final String MOTIVERING_PREFIX = "Motivering: ";
	private static final String DEFAULT_APPROVAL_MOTIVERING = "räddningstjänsten bedömer att rengöring (sotning) kan utföras på ett från brandskyddssynpunkt betryggande sätt och att sökanden har tillräcklig kunskap om anläggningens konstruktion och funktion.";
	private static final String DEFAULT_REJECTION_MOTIVERING = "räddningstjänsten bedömer efter manuell granskning att förutsättningarna för egensotning enligt 3 kap. 4 § LSO inte är uppfyllda.";
	private static final String VILLKOR_TID = "Villkor: (1) medgivandet gäller i %s från beslutsdatum och måste därefter förnyas genom ny ansökan, och kan återkallas dessförinnan om brandskyddskontroll visar brister, ";
	private static final String VILLKOR_TILLS_VIDARE = "Villkor: (1) medgivandet gäller tills vidare och kan återkallas om brandskyddskontroll visar brister, ";
	private static final String VILLKOR = "(2) utförda sotningar ska dokumenteras i en särskild liggare som kan visas vid brandskyddskontroll, (3) medgivandet upphör automatiskt vid ägarbyte av fastigheten.";

	private EgensotningDecisionTextBuilder() {}

	/**
	 * Beslutstexten för {@code decision.description}. Ryms inte hela texten kortas motiveringen och
	 * uppräkningen av objekt, men aldrig villkoren eller överklagandehänvisningen. Hela motiveringen
	 * finns i beslutsdokumentet, se {@link #documentMotivering}.
	 */
	public static String buildApprovalDescription(final EgensotningDetailsEntity details, final List<SotningsobjektEntity> objekt, final Forbund forbund) {
		final var fullText = approvalText(details, formatObjekt(objekt, Integer.MAX_VALUE), resolveMotivering(details, DEFAULT_APPROVAL_MOTIVERING), forbund);
		if (fullText.length() <= MAX_DESCRIPTION_LENGTH) {
			return fullText;
		}
		final var motivering = shortenMotivering(resolveMotivering(details, DEFAULT_APPROVAL_MOTIVERING));
		final var lengthWithoutObjekt = approvalText(details, "", motivering, forbund).length();

		return approvalText(details, formatObjekt(objekt, MAX_DESCRIPTION_LENGTH - lengthWithoutObjekt), motivering, forbund);
	}

	/** Motiveringen till beslutsdokumentet, i sin helhet. Resten av texten står i mallen {@code egensotning-beslut}. */
	public static String documentMotivering(final EgensotningDetailsEntity details, final boolean approved) {
		return StringUtils.capitalize(resolveMotivering(details, approved ? DEFAULT_APPROVAL_MOTIVERING : DEFAULT_REJECTION_MOTIVERING));
	}

	private static String approvalText(final EgensotningDetailsEntity details, final String objekt, final String motivering, final Forbund forbund) {
		final var sb = new StringBuilder("Ansökan om egensotning godkänd.");
		appendFastighet(sb, details);
		sb.append(" ").append(LAGSTOD);
		sb.append(" Sotningsobjekt som omfattas: ").append(objekt).append(".");
		sb.append(" ").append(MOTIVERING_PREFIX).append(motivering);
		sb.append(" ").append(validityCondition(forbund)).append(VILLKOR);
		sb.append(" ").append(overklagande(forbund, Optional.ofNullable(details).map(EgensotningDetailsEntity::getFastighetsbeteckning).orElse(null)));

		return sb.toString();
	}

	private static String validityCondition(final Forbund forbund) {
		final var giltighet = forbund.giltighet().egenSotningText();
		if (giltighet.isEmpty()) {
			return VILLKOR_TILLS_VIDARE;
		}
		return VILLKOR_TID.formatted(giltighet);
	}

	private static String shortenMotivering(final String motivering) {
		if (motivering.length() <= MAX_SHORTENED_MOTIVERING_LENGTH) {
			return motivering;
		}
		return motivering.substring(0, MAX_SHORTENED_MOTIVERING_LENGTH) + MOTIVERING_SHORTENED;
	}

	/**
	 * The handläggare-edited motivering when present, otherwise the supplied default. Editable from the
	 * details payload during manual review (single "Motivering"-rubrik, shared by godkännande/avslag).
	 */
	private static String resolveMotivering(final EgensotningDetailsEntity details, final String fallback) {
		return Optional.ofNullable(details)
			.map(EgensotningDetailsEntity::getMotivering)
			.filter(m -> !m.isBlank())
			.orElse(fallback);
	}

	private static void appendFastighet(final StringBuilder sb, final EgensotningDetailsEntity details) {
		Optional.ofNullable(details).map(EgensotningDetailsEntity::getFastighetsbeteckning)
			.filter(f -> !f.isBlank())
			.ifPresent(f -> sb.append(" Fastighet: ").append(f).append("."));
	}

	private static String formatObjekt(final List<SotningsobjektEntity> objekt, final int maxLength) {
		if (objekt == null || objekt.isEmpty()) {
			return "inga objekt angivna";
		}
		return joinWithin(objekt.stream().map(EgensotningDecisionTextBuilder::formatOne).toList(), maxLength);
	}

	private static String formatOne(final SotningsobjektEntity o) {
		final var parts = new StringJoiner(", ");
		Optional.ofNullable(o.getTyp()).ifPresent(parts::add);
		Optional.ofNullable(o.getFabrikat()).ifPresent(f -> parts.add("fabrikat " + f));
		Optional.ofNullable(o.getTillverkningsar()).ifPresent(y -> parts.add("tillv. " + y));
		Optional.ofNullable(o.getBransleslag()).ifPresent(b -> parts.add("bränsle " + b));
		Optional.ofNullable(o.getBranslemangd()).ifPresent(m -> parts.add("mängd " + m));
		Optional.ofNullable(o.getSotningsintervallVeckor()).ifPresent(v -> parts.add("sotningsintervall " + v + " veckor"));
		return parts.toString();
	}
}
