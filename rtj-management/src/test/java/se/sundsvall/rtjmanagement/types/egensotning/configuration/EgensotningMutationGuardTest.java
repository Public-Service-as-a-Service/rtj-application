package se.sundsvall.rtjmanagement.types.egensotning.configuration;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.springframework.http.HttpStatus.CONFLICT;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.ERRAND_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.assertProblem;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.errand;

class EgensotningMutationGuardTest {

	@ParameterizedTest
	@ValueSource(strings = {
		"DECIDED", "REJECTED", "REVOKED"
	})
	void finalErrandIsLocked(final String status) {
		assertProblem(() -> EgensotningMutationGuard.assertMutable(errand(status)), CONFLICT, ERRAND_ID, status);
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = {
		"REGISTERED", "AWAITING_SUPPLEMENTATION", "UNDER_MANUAL_REVIEW", "ONGOING"
	})
	void openErrandCanBeChanged(final String status) {
		assertThatCode(() -> EgensotningMutationGuard.assertMutable(errand(status))).doesNotThrowAnyException();
	}

	@Test
	void missingErrandIsIgnored() {
		assertThatCode(() -> EgensotningMutationGuard.assertMutable(null)).doesNotThrowAnyException();
	}
}
