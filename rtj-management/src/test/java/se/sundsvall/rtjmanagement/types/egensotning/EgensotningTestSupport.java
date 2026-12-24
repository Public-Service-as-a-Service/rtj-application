package se.sundsvall.rtjmanagement.types.egensotning;

import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.springframework.http.HttpStatus;
import se.sundsvall.dept44.problem.ThrowableProblem;
import se.sundsvall.rtjmanagement.core.integration.db.model.ErrandEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Gemensamma testdata och kontroller för egensotningens enhetstester. */
public final class EgensotningTestSupport {

	public static final String MUNICIPALITY_ID = "2281";
	public static final String NAMESPACE = "EGENSOTNING";
	public static final String ERRAND_ID = "8f0ad7f0-6f0f-4c0a-9a59-3f1f6f0c1d11";
	public static final String PERSONNUMMER = "191212121212";
	public static final String FASTIGHET = "Sundsvall Testbyn 1:23";
	public static final String EMAIL = "testa.testsson@example.com";

	private EgensotningTestSupport() {}

	public static ErrandEntity errand(final String status) {
		return ErrandEntity.create()
			.withId(ERRAND_ID)
			.withMunicipalityId(MUNICIPALITY_ID)
			.withNamespace(NAMESPACE)
			.withTypeSlug("EGENSOTNING")
			.withStatus(status)
			.withErrandNumber("EGS-2026-0001")
			.withApplicantEmail(EMAIL);
	}

	public static void assertProblem(final ThrowingCallable call, final HttpStatus status, final String... messageParts) {
		assertThatThrownBy(call).isInstanceOfSatisfying(ThrowableProblem.class, problem -> {
			assertThat(problem.getStatus()).isEqualTo(status);
			assertThat(problem.getMessage()).contains(messageParts);
		});
	}
}
