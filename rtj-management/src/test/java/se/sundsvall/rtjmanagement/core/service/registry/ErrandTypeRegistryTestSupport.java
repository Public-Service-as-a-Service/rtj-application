package se.sundsvall.rtjmanagement.core.service.registry;

import java.util.List;

/** Ger tester i andra paket ett riktigt register med egna ärendetyper. */
public final class ErrandTypeRegistryTestSupport {

	private ErrandTypeRegistryTestSupport() {}

	public static ErrandTypeRegistry registry(final ErrandTypeContribution... types) {
		return new ErrandTypeRegistryImpl(List.of(types));
	}
}
