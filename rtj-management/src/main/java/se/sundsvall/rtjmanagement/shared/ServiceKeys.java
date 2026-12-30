package se.sundsvall.rtjmanagement.shared;

import java.net.URI;
import java.util.regex.Pattern;

/** Kraven på nycklarna mellan tjänsterna, och på adresserna som de skickas till. */
public final class ServiceKeys {

	private static final Pattern KEY = Pattern.compile("[\\x21-\\x7e]{32,}");
	private static final Pattern INTERNAL_HOST = Pattern.compile("[^.]+|127\\.0\\.0\\.1");

	private ServiceKeys() {}

	public static void requireKey(final String name, final String key) {
		if (key == null || !KEY.matcher(key).matches()) {
			throw new IllegalArgumentException("%s saknas eller är för kort. Skapa den med: openssl rand -hex 32".formatted(name));
		}
	}

	/** Utan HTTPS går nyckeln i klartext. Det godtas bara på Docker-nätet, där adresserna är namn utan punkt. */
	public static void requireSafeAddress(final String name, final String address) {
		final var uri = URI.create(address == null ? "" : address);
		final var internal = uri.getHost() != null && INTERNAL_HOST.matcher(uri.getHost()).matches();
		if (!"https".equals(uri.getScheme()) && !("http".equals(uri.getScheme()) && internal)) {
			throw new IllegalArgumentException("%s måste börja med https:// när tjänsten ligger utanför det interna nätet".formatted(name));
		}
	}
}
