package se.sundsvall.operaton.core.callers;

import java.util.List;
import java.util.stream.Stream;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * The keys this service accepts. It does not start without the errand service's key. The process modeler is optional:
 * without a key it is refused.
 */
@ConfigurationProperties("operaton.callers")
record CallerProperties(@DefaultValue("") String arendetjanst, @DefaultValue("") String modellerare) {

	CallerProperties {
		ServiceKeys.requireKey("NYCKEL_ARENDETJANST", arendetjanst);
		if (!modellerare.isEmpty()) {
			ServiceKeys.requireKey("NYCKEL_MODELLERARE", modellerare);
		}
		if (arendetjanst.equals(modellerare)) {
			throw new IllegalArgumentException("NYCKEL_ARENDETJANST och NYCKEL_MODELLERARE är samma. Varje anropare ska ha en egen nyckel");
		}
	}

	List<String> keys() {
		return Stream.of(arendetjanst, modellerare).filter(key -> !key.isEmpty()).toList();
	}
}
