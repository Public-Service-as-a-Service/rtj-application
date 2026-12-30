package se.sundsvall.operaton.core.callers;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/** The key this service accepts, the errand service's. It does not start without it. */
@ConfigurationProperties("operaton.callers")
record CallerProperties(@DefaultValue("") String arendetjanst) {

	CallerProperties {
		ServiceKeys.requireKey("NYCKEL_ARENDETJANST", arendetjanst);
	}

	List<String> keys() {
		return List.of(arendetjanst);
	}
}
