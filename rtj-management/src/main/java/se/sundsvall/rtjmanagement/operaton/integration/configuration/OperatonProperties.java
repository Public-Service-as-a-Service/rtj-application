package se.sundsvall.rtjmanagement.operaton.integration.configuration;

import org.springframework.boot.context.properties.ConfigurationProperties;
import se.sundsvall.rtjmanagement.shared.ServiceKeys;

/** apiKey är ärendetjänstens egen nyckel, som processmotorn känner igen den på. */
@ConfigurationProperties("integration.operaton")
public record OperatonProperties(String url, String apiKey, int connectTimeout, int readTimeout) {

	public OperatonProperties {
		ServiceKeys.requireSafeAddress("OPERATON_URL", url);
		ServiceKeys.requireKey("NYCKEL_ARENDETJANST", apiKey);
	}
}
