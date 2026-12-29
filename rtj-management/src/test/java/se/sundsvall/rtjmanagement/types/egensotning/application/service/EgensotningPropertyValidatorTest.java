package se.sundsvall.rtjmanagement.types.egensotning.application.service;

import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.lantmateriet.LantmaterietIntegration;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.lantmateriet.model.Registerbeteckningsreferens;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.MEDELPAD;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.PROVFORBUND;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.assertProblem;

@ExtendWith(MockitoExtension.class)
class EgensotningPropertyValidatorTest {

	@Mock
	private LantmaterietIntegration lantmaterietIntegration;

	private EgensotningPropertyValidator validator;

	@BeforeEach
	void setUp() {
		validator = new EgensotningPropertyValidator(lantmaterietIntegration, MEDELPAD);
	}

	@Test
	void canonicalNameFromLantmaterietAllowsIncompleteInput() {
		lantmaterietReturns("Testbyn 1:23", "SUNDSVALL TESTBYN 1:23");

		assertThatCode(() -> validator.assertValid("Testbyn 1:23")).doesNotThrowAnyException();
	}

	@Test
	void canonicalNameFromLantmaterietWinsOverSubmittedValue() {
		lantmaterietReturns("Sundsvall Testbyn 1:23", "HÄRNÖSAND TESTBYN 1:23");

		assertProblem(() -> validator.assertValid("Sundsvall Testbyn 1:23"), BAD_REQUEST, "fel område");
	}

	@Test
	void fallsBackToSubmittedValueWithoutMatch() {
		when(lantmaterietIntegration.findReferens("Timrå Testbyn 1:1")).thenReturn(Optional.empty());
		when(lantmaterietIntegration.findReferens("Härnösand Testbyn 1:1")).thenReturn(Optional.empty());

		assertThatCode(() -> validator.assertValid("Timrå Testbyn 1:1")).doesNotThrowAnyException();
		assertProblem(() -> validator.assertValid("Härnösand Testbyn 1:1"), BAD_REQUEST, "fel område");
	}

	@Test
	void fallsBackToSubmittedValueWhenCanonicalNameIsBlank() {
		lantmaterietReturns("Ånge Testbyn 1:1", " ");

		assertThatCode(() -> validator.assertValid("Ånge Testbyn 1:1")).doesNotThrowAnyException();
	}

	@Test
	void errorNamesTheMunicipalitiesOfTheForbund() {
		final var provforbund = new EgensotningPropertyValidator(lantmaterietIntegration, PROVFORBUND);

		assertThatCode(() -> provforbund.assertValid("Norra Provköping Testbyn 1:1")).doesNotThrowAnyException();
		assertProblem(() -> provforbund.assertValid("Sundsvall Testbyn 1:1"), BAD_REQUEST, "fel område", "Provstad, Norra Provköping");
	}

	private void lantmaterietReturns(final String submitted, final String canonical) {
		when(lantmaterietIntegration.findReferens(submitted)).thenReturn(Optional.of(new Registerbeteckningsreferens("id", "enhet", canonical)));
	}
}
