package se.sundsvall.operaton.workers.rtjmanagement.configuration;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import se.sundsvall.operaton.core.callers.ServiceKeys;

/**
 * apiKey is this service's own key, which rtj-management recognises it by. caseWorkers are the user ids that are
 * notified when an errand needs a case worker. Empty means that nobody is.
 */
@ConfigurationProperties("integration.rtj-management")
public record RtjManagementProperties(String url, String apiKey, int connectTimeout, int readTimeout, @DefaultValue List<String> caseWorkers) {

	public RtjManagementProperties {
		ServiceKeys.requireSafeAddress("RTJ_MANAGEMENT_URL", url);
		ServiceKeys.requireKey("NYCKEL_PROCESSMOTOR", apiKey);
	}
}
