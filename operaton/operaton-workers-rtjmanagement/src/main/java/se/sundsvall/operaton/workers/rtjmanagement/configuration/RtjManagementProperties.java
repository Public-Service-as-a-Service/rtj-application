package se.sundsvall.operaton.workers.rtjmanagement.configuration;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/** caseWorkers are the user ids that are notified when an errand needs a case worker. Empty means that nobody is. */
@ConfigurationProperties("integration.rtj-management")
public record RtjManagementProperties(int connectTimeout, int readTimeout, @DefaultValue List<String> caseWorkers) {
}
