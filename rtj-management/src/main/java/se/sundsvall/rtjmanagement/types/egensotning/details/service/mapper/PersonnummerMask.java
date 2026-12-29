package se.sundsvall.rtjmanagement.types.egensotning.details.service.mapper;

/** Döljer de fyra sista siffrorna i ett personnummer, på samma sätt som webben ({@code maskPersonNumber}). */
final class PersonnummerMask {

	private static final int HIDDEN_DIGITS = 4;

	private PersonnummerMask() {}

	static String mask(final String personnummer) {
		final var digits = personnummer.replaceAll("\\D", "");
		if (digits.length() < HIDDEN_DIGITS) {
			return personnummer.isBlank() ? "" : "XXXXXXXX-XXXX";
		}
		return digits.substring(0, digits.length() - HIDDEN_DIGITS) + "-XXXX";
	}
}
