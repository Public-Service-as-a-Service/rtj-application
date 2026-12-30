package se.sundsvall.operaton.workers.simulated;

import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.ComponentScan;

@AutoConfiguration
@ComponentScan("se.sundsvall.operaton.workers.simulated")
@EnableConfigurationProperties(SimulationProperties.class)
public class SimulatedWorkersAutoConfiguration {
}
