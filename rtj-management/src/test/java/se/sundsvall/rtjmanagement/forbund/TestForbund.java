package se.sundsvall.rtjmanagement.forbund;

import java.io.IOException;
import java.io.UncheckedIOException;

/** Förbunden ur de riktiga filerna i mappen forbund. */
public final class TestForbund {

	public static final Forbund MEDELPAD = read("medelpad");

	/** Påhittat, med två län och en kommun med två ord i namnet. */
	public static final Forbund PROVFORBUND = read(ForbundConfiguration.PROVFORBUND);

	private TestForbund() {}

	private static Forbund read(final String id) {
		try {
			return ForbundConfiguration.read(id);
		} catch (final IOException e) {
			throw new UncheckedIOException(e);
		}
	}
}
