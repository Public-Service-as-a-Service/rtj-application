package se.sundsvall.operaton.core.callers;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

class ServiceKeysTest {

	@Test
	void acceptsAKeyOf32Characters() {
		assertThatCode(() -> ServiceKeys.requireKey("NYCKEL", "k".repeat(32))).doesNotThrowAnyException();
	}

	@ParameterizedTest
	@NullAndEmptySource
	@ValueSource(strings = {
		"1234567890123456789012345678901", "med mellanslag 12345678901234567890", "åäö45678901234567890123456789012345"
	})
	void refusesAMissingOrWeakKeyWithoutShowingIt(final String key) {
		assertThatIllegalArgumentException().isThrownBy(() -> ServiceKeys.requireKey("NYCKEL", key))
			.withMessage("NYCKEL saknas eller är för kort. Skapa den med: openssl rand -hex 32");
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"https://rtj.example.com", "http://rtj-test-rtj:8080", "http://localhost:8080", "http://127.0.0.1:8080"
	})
	void acceptsHttpsAndTheInternalNetwork(final String address) {
		assertThatCode(() -> ServiceKeys.requireSafeAddress("RTJ_MANAGEMENT_URL", address)).doesNotThrowAnyException();
	}

	@ParameterizedTest
	@NullAndEmptySource
	@ValueSource(strings = {
		"http://rtj.example.com", "http://10.0.0.5:8080", "rtj:8080", "ftp://rtj"
	})
	void refusesToSendTheKeyUnencrypted(final String address) {
		assertThatIllegalArgumentException().isThrownBy(() -> ServiceKeys.requireSafeAddress("RTJ_MANAGEMENT_URL", address))
			.withMessageContaining("RTJ_MANAGEMENT_URL måste börja med https://");
	}
}
