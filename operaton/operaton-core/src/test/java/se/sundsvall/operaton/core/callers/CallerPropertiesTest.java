package se.sundsvall.operaton.core.callers;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

class CallerPropertiesTest {

	private static final String ARENDETJANST = "a".repeat(32);
	private static final String MODELLERARE = "m".repeat(32);

	@Test
	void theModelerIsLetInOnlyWhenItHasAKey() {
		assertThat(new CallerProperties(ARENDETJANST, "").keys()).containsExactly(ARENDETJANST);
		assertThat(new CallerProperties(ARENDETJANST, MODELLERARE).keys()).containsExactly(ARENDETJANST, MODELLERARE);
	}

	@Test
	void refusesMissingWeakAndSharedKeys() {
		assertThatIllegalArgumentException().isThrownBy(() -> new CallerProperties("", MODELLERARE)).withMessageContaining("NYCKEL_ARENDETJANST");
		assertThatIllegalArgumentException().isThrownBy(() -> new CallerProperties(ARENDETJANST, "kort")).withMessageContaining("NYCKEL_MODELLERARE");
		assertThatIllegalArgumentException().isThrownBy(() -> new CallerProperties(ARENDETJANST, ARENDETJANST)).withMessageContaining("Varje anropare ska ha en egen nyckel");
	}
}
