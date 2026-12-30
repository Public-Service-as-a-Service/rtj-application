package se.sundsvall.rtjmanagement.forbund;

import java.time.LocalDate;
import java.time.MonthDay;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.stream.IntStream;

/**
 * Hur länge förbundets medgivanden och tillstånd gäller.
 *
 * @param egenSotning     antal år ett medgivande till egen sotning gäller, 0 = tills vidare
 * @param brandfarligVara antal år ett tillstånd för brandfarlig vara gäller
 * @param explosivVara    antal år ett tillstånd för explosiv vara gäller, högst tre (19 b § LBE)
 * @param slutdatum       fasta datum (MM-DD) som slutdatumet flyttas fram till, så att påminnelser kan skickas samlat.
 *                        Tom lista ger slutdatum på dagen. Explosiv vara flyttas aldrig förbi tre år.
 */
public record Giltighet(Integer egenSotning, Integer brandfarligVara, Integer explosivVara, List<String> slutdatum) {

	static final int MAX_EXPLOSIV_VARA = 3;

	private static final String EXPLOSIV_VARA = "EXPLOSIV_VARA";
	private static final List<String> RAKNEORD = List.of("noll", "ett", "två", "tre", "fyra", "fem", "sex", "sju", "åtta", "nio", "tio", "elva", "tolv");
	private static final DateTimeFormatter DATUM = DateTimeFormatter.ofPattern("d MMMM", Locale.of("sv", "SE"));

	/** Sista dagen för ett medgivande till egen sotning. {@code null} när det gäller tills vidare. */
	public LocalDate egenSotningTill(final LocalDate fran) {
		if (egenSotning == 0) {
			return null;
		}
		return nextFixedDate(fran.plusYears(egenSotning));
	}

	/** Sista dagen för ett tillstånd av typen, till exempel EXPLOSIV_VARA. */
	public LocalDate tillstandTill(final LocalDate fran, final String permitType) {
		if (EXPLOSIV_VARA.equals(permitType)) {
			final var fixed = nextFixedDate(fran.plusYears(explosivVara));
			final var latest = fran.plusYears(MAX_EXPLOSIV_VARA);
			return fixed.isAfter(latest) ? latest : fixed;
		}
		return nextFixedDate(fran.plusYears(brandfarligVara));
	}

	/** Om tillståndet skulle gälla längre än lagen tillåter: explosiv vara högst tre år (19 b § LBE). */
	public static boolean exceedsLegalMaximum(final LocalDate fran, final LocalDate till, final String permitType) {
		return EXPLOSIV_VARA.equals(permitType) && till.isAfter(fran.plusYears(MAX_EXPLOSIV_VARA));
	}

	/** Tiden som den skrivs i beslut: "sex (6) år". Tom när medgivandet gäller tills vidare. */
	public String egenSotningText() {
		if (egenSotning == 0) {
			return "";
		}
		return toText(egenSotning);
	}

	public String brandfarligVaraText() {
		return "Tillståndet gäller i %s från beslutsdatum%s.".formatted(toText(brandfarligVara), fixedDatesText());
	}

	public String explosivVaraText() {
		// Vid tre år finns inget utrymme att flytta slutdatumet till ett fast datum.
		return "Tillståndet gäller i högst %s (19 b § LBE)%s.".formatted(toText(explosivVara), explosivVara < MAX_EXPLOSIV_VARA ? fixedDatesText() : "");
	}

	static MonthDay toMonthDay(final String datum) {
		return MonthDay.parse("--" + datum);
	}

	private static String toText(final int ar) {
		if (ar < RAKNEORD.size()) {
			return "%s (%d) år".formatted(RAKNEORD.get(ar), ar);
		}
		return ar + " år";
	}

	private String fixedDatesText() {
		if (slutdatum.isEmpty()) {
			return "";
		}
		final var datum = slutdatum.stream().map(Giltighet::toMonthDay).sorted().map(DATUM::format).toList();
		final var sista = datum.getLast();
		final var ovriga = String.join(", ", datum.subList(0, datum.size() - 1));
		return ", dock längst till nästkommande fasta datum (%s)".formatted(ovriga.isEmpty() ? sista : ovriga + " eller " + sista);
	}

	/** Det första fasta datumet på eller efter dagen. */
	private LocalDate nextFixedDate(final LocalDate dag) {
		return IntStream.rangeClosed(0, 1).boxed()
			.flatMap(ar -> slutdatum.stream().map(datum -> toMonthDay(datum).atYear(dag.getYear() + ar)))
			.filter(datum -> !datum.isBefore(dag))
			.sorted()
			.findFirst()
			.orElse(dag);
	}
}
