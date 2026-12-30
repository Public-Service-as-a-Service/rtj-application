package se.sundsvall.rtjmanagement.anropare;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import se.sundsvall.rtjmanagement.shared.ServiceKeys;

/** Nycklarna som ärendetjänsten godtar. Tjänsten startar inte om någon saknas, är för kort eller används av båda. */
@ConfigurationProperties("anropare")
record AnroparProperties(@DefaultValue("") String webb, @DefaultValue("") String processmotor) {

	AnroparProperties {
		ServiceKeys.requireKey("NYCKEL_WEBB", webb);
		ServiceKeys.requireKey("NYCKEL_PROCESSMOTOR", processmotor);
		if (webb.equals(processmotor)) {
			throw new IllegalArgumentException("NYCKEL_WEBB och NYCKEL_PROCESSMOTOR är samma. Varje anropare ska ha en egen nyckel");
		}
	}
}
