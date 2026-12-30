package se.sundsvall.operaton.workers.simulated;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/** The external systems this environment pretends to reach. Empty means that nothing is simulated. */
@ConfigurationProperties("integration.simulated")
public record SimulationProperties(@DefaultValue List<String> systems) {
}
