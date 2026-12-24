package se.sundsvall.rtjmanagement.types.egensotning.details.service;

import generated.se.sundsvall.templating.RenderRequest;
import java.time.OffsetDateTime;
import java.util.List;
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
import org.springframework.test.util.ReflectionTestUtils;
import se.sundsvall.rtjmanagement.attachments.service.AttachmentService;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.core.integration.db.model.ErrandEntity;
import se.sundsvall.rtjmanagement.shared.DecisionRecorded;
import se.sundsvall.rtjmanagement.stakeholders.api.model.Stakeholder;
import se.sundsvall.rtjmanagement.stakeholders.service.StakeholderService;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.EgensotningDetailsRepository;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.model.EgensotningDetailsEntity;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.templating.TemplatingIntegration;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.templating.TemplatingMapper;
import se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.integration.db.SotningsobjektRepository;
import se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.integration.db.model.SotningsobjektEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.ERRAND_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.FASTIGHET;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.MUNICIPALITY_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.NAMESPACE;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.errand;

@ExtendWith(MockitoExtension.class)
class EgensotningDecisionListenerTest {

	private static final byte[] PDF = {
		1, 2, 3
	};

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private EgensotningDetailsRepository detailsRepository;

	@Mock
	private SotningsobjektRepository sotningsobjektRepository;

	@Mock
	private StakeholderService stakeholderService;

	@Mock
	private TemplatingIntegration templatingIntegration;

	@Mock
	private AttachmentService attachmentService;

	@Captor
	private ArgumentCaptor<RenderRequest> requestCaptor;

	private final TemplatingMapper templatingMapper = new TemplatingMapper();
	private EgensotningDecisionListener listener;

	@BeforeEach
	void setUp() {
		ReflectionTestUtils.setField(templatingMapper, "templateIdentifier", "egensotning-beslut");
		listener = new EgensotningDecisionListener(errandRepository, detailsRepository, sotningsobjektRepository, stakeholderService, templatingMapper, templatingIntegration, attachmentService);
	}

	@Test
	void approvalStoresPdf() {
		final var details = details().withMotivering("Redigerad motivering.");
		pdfIsRendered(errand("DECIDED"), details);

		listener.on(event("APPROVED"));

		assertThat(requestCaptor.getValue().getIdentifier()).isEqualTo("egensotning-beslut");
		assertThat(requestCaptor.getValue().getParameters())
			.containsEntry("approved", true)
			.containsEntry("applicantName", "Testa Testsson");
		// Texten byggs om från aktuella uppgifter, inte från beslutets lagrade beskrivning.
		assertThat((String) requestCaptor.getValue().getParameters().get("decisionText"))
			.startsWith("Ansökan om egensotning godkänd.")
			.contains("Kamin", "Redigerad motivering.")
			.doesNotContain("Gammal text");
		verify(attachmentService).createAttachment(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, PDF, "beslut-egensotning-EGS-2026-0001.pdf", "application/pdf", "DECISION");
	}

	@Test
	void rejectionStoresPdf() {
		final var details = details();
		pdfIsRendered(errand("REJECTED"), details);

		listener.on(event("REJECTED"));

		assertThat(requestCaptor.getValue().getParameters()).containsEntry("approved", false);
		assertThat((String) requestCaptor.getValue().getParameters().get("decisionText")).startsWith("Ansökan om egensotning avslås");
		verify(attachmentService).createAttachment(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, PDF, "beslut-egensotning-EGS-2026-0001.pdf", "application/pdf", "DECISION");
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = " ")
	void fileNameUsesDecisionIdWithoutErrandNumber(final String errandNumber) {
		pdfIsRendered(errand("REJECTED").withErrandNumber(errandNumber), null);

		listener.on(event("REJECTED"));

		verify(attachmentService).createAttachment(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, PDF, "beslut-egensotning-decision-1.pdf", "application/pdf", "DECISION");
	}

	@Test
	void existingDecisionPdfIsKept() {
		final var details = details();
		errandAndDetails(errand("DECIDED"), details);
		when(attachmentService.hasAttachmentOfCategory(ERRAND_ID, "DECISION")).thenReturn(true);

		listener.on(event("APPROVED"));

		verifyNoMoreInteractions(attachmentService);
		verifyNoInteractions(templatingIntegration);
	}

	@Test
	void otherErrandTypesAreIgnored() {
		listener.on(new DecisionRecorded("decision-1", ERRAND_ID, "ANNAN_TYP", "APPROVED", null, null, null));

		verifyNoInteractions(errandRepository, detailsRepository, attachmentService, templatingIntegration);
	}

	@Test
	void missingErrandIsIgnored() {
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.empty());

		listener.on(event("APPROVED"));

		verifyNoInteractions(detailsRepository, attachmentService, templatingIntegration);
	}

	@Test
	void templatingFailureStoresNothingAndIsPropagatedForRetry() {
		errandAndDetails(errand("REJECTED"), details());
		when(templatingIntegration.renderPdf(eq(MUNICIPALITY_ID), any())).thenThrow(new IllegalStateException("nere"));

		assertThatThrownBy(() -> listener.on(event("REJECTED"))).hasMessage("nere");

		verify(attachmentService).hasAttachmentOfCategory(ERRAND_ID, "DECISION");
		verifyNoMoreInteractions(attachmentService);
	}

	private void pdfIsRendered(final ErrandEntity errand, final EgensotningDetailsEntity details) {
		errandAndDetails(errand, details);
		when(sotningsobjektRepository.findByErrandIdOrderByTypAscFabrikatAsc(ERRAND_ID)).thenReturn(List.of(SotningsobjektEntity.create().withTyp("Kamin")));
		when(stakeholderService.readAll(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID)).thenReturn(List.of(
			Stakeholder.create().withRole("BSK").withFirstName("Kontroll").withLastName("Kontrollsson"),
			Stakeholder.create().withRole("APPLICANT").withFirstName("Testa").withLastName("Testsson")));
		when(templatingIntegration.renderPdf(eq(MUNICIPALITY_ID), requestCaptor.capture())).thenReturn(PDF);
	}

	private void errandAndDetails(final ErrandEntity errand, final EgensotningDetailsEntity details) {
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.of(errand));
		when(detailsRepository.findByErrandId(ERRAND_ID)).thenReturn(Optional.ofNullable(details));
	}

	private static EgensotningDetailsEntity details() {
		return EgensotningDetailsEntity.create().withErrandId(ERRAND_ID).withFastighetsbeteckning(FASTIGHET);
	}

	private static DecisionRecorded event(final String outcome) {
		return new DecisionRecorded("decision-1", ERRAND_ID, "EGENSOTNING", outcome, "Gammal text", "bsk-1", OffsetDateTime.parse("2026-12-31T12:00:00Z"));
	}
}
