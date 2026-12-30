package se.sundsvall.rtjmanagement.forbund;

import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * Uppgifterna i förbundets fil.
 *
 * @param namn         namnet i brevhuvud och e-post
 * @param formelltNamn förbundets juridiska namn, dit ett överklagande skickas
 * @param avsandare    adressen som e-post skickas från
 * @param meddelanden  adaptern som skickar meddelanden, till exempel {@code smtp}
 * @param kommuner     förbundets medlemskommuner
 * @param giltighet    hur länge medgivanden och tillstånd gäller
 */
public record Forbund(String namn, String formelltNamn, String avsandare, String meddelanden, List<Kommun> kommuner, Giltighet giltighet) {

	private static final String OKAND_LANSSTYRELSE = "länsstyrelsen i det län där fastigheten ligger";

	/** Länsstyrelsen anges per kommun, eftersom ett förbund kan ligga i flera län. */
	public record Kommun(String namn, String lansstyrelse) {}

	public List<String> kommunnamn() {
		return kommuner.stream().map(Kommun::namn).toList();
	}

	/** Kommunen som fastighetsbeteckningen börjar med, till exempel Sundsvall i "SUNDSVALL STENSTADEN 1:23". */
	public Optional<Kommun> kommunFor(final String fastighetsbeteckning) {
		final var fastighet = normalize(fastighetsbeteckning) + " ";
		return kommuner.stream()
			.filter(kommun -> fastighet.startsWith(normalize(kommun.namn()) + " "))
			.max(Comparator.comparingInt(kommun -> kommun.namn().length()));
	}

	/**
	 * Länsstyrelsen som ett beslut om fastigheten överklagas till. Går kommunen inte att utläsa och förbundet ligger i
	 * flera län nämns ingen länsstyrelse vid namn, så att beslutet aldrig pekar ut fel myndighet.
	 */
	public String lansstyrelseFor(final String fastighetsbeteckning) {
		return kommunFor(fastighetsbeteckning).map(Kommun::lansstyrelse).orElseGet(() -> {
			final var alla = kommuner.stream().map(Kommun::lansstyrelse).distinct().toList();
			return alla.size() == 1 ? alla.getFirst() : OKAND_LANSSTYRELSE;
		});
	}

	private static String normalize(final String value) {
		return Optional.ofNullable(value).orElse("").trim().replaceAll("\\s+", " ").toUpperCase(Locale.ROOT);
	}
}
