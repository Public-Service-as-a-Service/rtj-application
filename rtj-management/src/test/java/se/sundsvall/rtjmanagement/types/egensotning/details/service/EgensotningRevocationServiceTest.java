package se.sundsvall.rtjmanagement.types.egensotning.details.service;

import java.time.LocalDate;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.rtjmanagement.core.api.model.PatchErrand;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.core.integration.db.model.ErrandEntity;
import se.sundsvall.rtjmanagement.core.service.ErrandService;
import se.sundsvall.rtjmanagement.meddelanden.service.Epost;
import se.sundsvall.rtjmanagement.meddelanden.service.MeddelandeService;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.EgensotningDetailsRepository;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.model.EgensotningDetailsEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.MEDELPAD;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.PROVFORBUND;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.EMAIL;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.ERRAND_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.FASTIGHET;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.MUNICIPALITY_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.NAMESPACE;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.assertProblem;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.errand;

@ExtendWith(MockitoExtension.class)
class EgensotningRevocationServiceTest {

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private EgensotningDetailsRepository detailsRepository;

	@Mock
	private ErrandService errandService;

	@Mock
	private MeddelandeService meddelandeService;

	private EgensotningRevocationService service;

	@BeforeEach
	void setUp() {
		service = new EgensotningRevocationService(errandRepository, detailsRepository, errandService, meddelandeService, MEDELPAD);
	}

	@Captor
	private ArgumentCaptor<Epost> emailCaptor;

	@Test
	void revokeUpdatesStatusAndDetailsAndInformsApplicant() {
		final var details = details();
		errandFound(errand("DECIDED"));
		when(detailsRepository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(details));

		service.revoke(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, "BSK_FAILED");

		verify(errandService).updateErrand(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, PatchErrand.create().withStatus("REVOKED"));
		verify(detailsRepository).save(details);
		assertThat(details.getValidUntil()).isNull();
		assertThat(details.getValidFrom()).isEqualTo("2026-01-01");
		assertThat(details.getRevokedAt()).isNotNull();
		assertThat(details.getRevocationReason()).isEqualTo("BSK_FAILED");
		verify(meddelandeService).skickaEpost(eq(MUNICIPALITY_ID), emailCaptor.capture());
		assertThat(emailCaptor.getValue().mottagare()).isEqualTo(EMAIL);
		assertThat(emailCaptor.getValue().amne()).isEqualTo("Ditt beslut om egensotning har återkallats");
		assertThat(emailCaptor.getValue().text()).isEqualTo("Hej! Ditt beslut om egensotning för " + FASTIGHET + " har återkallats. Du behöver fortsättningsvis anlita ordinarie "
			+ "sotning tills ett nytt medgivande har beviljats. Vid frågor, kontakta Räddningstjänsten Medelpad.");
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = " ")
	void missingPropertyGetsGenericText(final String fastighet) {
		errandFound(errand("DECIDED"));
		when(detailsRepository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(details().withFastighetsbeteckning(fastighet)));

		service.revoke(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, "BSK_FAILED");

		verify(meddelandeService).skickaEpost(eq(MUNICIPALITY_ID), emailCaptor.capture());
		assertThat(emailCaptor.getValue().text()).contains("egensotning för din fastighet har återkallats");
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = " ")
	void missingEmailStillRevokes(final String email) {
		final var details = details();
		errandFound(errand("DECIDED").withApplicantEmail(email));
		when(detailsRepository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(details));

		service.revoke(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, "BSK_FAILED");

		assertThat(details.getRevokedAt()).isNotNull();
		verify(detailsRepository).save(details);
		verifyNoInteractions(meddelandeService);
	}

	@Test
	void failedEmailDoesNotUndoRevocation() {
		final var details = details();
		errandFound(errand("DECIDED"));
		when(detailsRepository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(details));
		when(meddelandeService.skickaEpost(eq(MUNICIPALITY_ID), any())).thenThrow(new IllegalStateException("nere"));

		service.revoke(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, "BSK_FAILED");

		assertThat(details.getRevocationReason()).isEqualTo("BSK_FAILED");
		verify(detailsRepository).save(details);
	}

	@Test
	void failedStatusChangeStopsEverythingElse() {
		errandFound(errand("DECIDED"));
		doThrow(Problem.valueOf(CONFLICT, "stopp")).when(errandService).updateErrand(eq(MUNICIPALITY_ID), eq(NAMESPACE), eq(ERRAND_ID), any());

		assertProblem(() -> service.revoke(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, "BSK_FAILED"), CONFLICT, "stopp");

		verifyNoInteractions(detailsRepository, meddelandeService);
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"REGISTERED", "ONGOING", "REJECTED", "REVOKED"
	})
	void onlyDecidedErrandsCanBeRevoked(final String status) {
		errandFound(errand(status));

		assertProblem(() -> service.revoke(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, "BSK_FAILED"), CONFLICT, status);
		verifyNoInteractions(errandService, detailsRepository, meddelandeService);
	}

	@Test
	void missingErrand() {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, NAMESPACE, MUNICIPALITY_ID)).thenReturn(Optional.empty());

		assertProblem(() -> service.revoke(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, "BSK_FAILED"), NOT_FOUND, ERRAND_ID);
		verifyNoInteractions(errandService, detailsRepository, meddelandeService);
	}

	@Test
	void wrongErrandType() {
		errandFound(errand("DECIDED").withTypeSlug("ANNAN_TYP"));

		assertProblem(() -> service.revoke(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, "BSK_FAILED"), BAD_REQUEST, "ANNAN_TYP");
		verifyNoInteractions(errandService, detailsRepository, meddelandeService);
	}

	private void errandFound(final ErrandEntity errand) {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, NAMESPACE, MUNICIPALITY_ID)).thenReturn(Optional.of(errand));
	}

	private static EgensotningDetailsEntity details() {
		return EgensotningDetailsEntity.create().withErrandId(ERRAND_ID).withFastighetsbeteckning(FASTIGHET)
			.withValidFrom(LocalDate.of(2026, 1, 1)).withValidUntil(LocalDate.of(2032, 3, 1));
	}

	@Test
	void emailNamesTheForbund() {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, NAMESPACE, MUNICIPALITY_ID)).thenReturn(Optional.of(errand("DECIDED")));
		when(detailsRepository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(EgensotningDetailsEntity.create().withErrandId(ERRAND_ID)));

		new EgensotningRevocationService(errandRepository, detailsRepository, errandService, meddelandeService, PROVFORBUND).revoke(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, "orsak");

		verify(meddelandeService).skickaEpost(eq(MUNICIPALITY_ID), emailCaptor.capture());
		assertThat(emailCaptor.getValue().text()).contains("Räddningstjänsten Provbygden").doesNotContain("Medelpad");
	}
}
