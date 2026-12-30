package se.sundsvall.operaton.core.callers;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

class CallerPropertiesTest {

	private static final String ARENDETJANST = "a".repeat(32);

	/** An installation may still have the key of the removed process modeler. It must not let anyone in. */
	@Test
	void letsInOnlyTheErrandService() {
		new ApplicationContextRunner()
			.withUserConfiguration(CallerConfiguration.class)
			.withPropertyValues("operaton.callers.arendetjanst=" + ARENDETJANST, "operaton.callers.modellerare=" + "m".repeat(32))
			.run(context -> assertThat(context.getBean(CallerProperties.class).keys()).containsExactly(ARENDETJANST));
	}

	@Test
	void refusesMissingAndWeakKeys() {
		assertThatIllegalArgumentException().isThrownBy(() -> new CallerProperties("")).withMessageContaining("NYCKEL_ARENDETJANST");
		assertThatIllegalArgumentException().isThrownBy(() -> new CallerProperties("kort")).withMessageContaining("NYCKEL_ARENDETJANST");
	}
}
