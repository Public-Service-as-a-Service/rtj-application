package se.sundsvall.operaton.workers;

import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.ComponentScan.Filter;
import org.springframework.context.annotation.FilterType;

/**
 * Scans the worker framework + topic catalog beans in this module, but excludes the
 * {@code workers.rtjmanagement} subpackage so that concrete-worker module is only
 * activated when its own AutoConfiguration is on the classpath.
 */
@AutoConfiguration
@ComponentScan(
	basePackages = "se.sundsvall.operaton.workers",
	excludeFilters = @Filter(
		type = FilterType.REGEX,
		pattern = "se\\.sundsvall\\.operaton\\.workers\\.rtjmanagement\\..*"))
public class WorkersAutoConfiguration {
}
