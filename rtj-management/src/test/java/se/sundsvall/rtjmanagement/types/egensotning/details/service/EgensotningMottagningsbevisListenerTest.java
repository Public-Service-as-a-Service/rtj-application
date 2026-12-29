package se.sundsvall.rtjmanagement.types.egensotning.details.service;

import generated.se.sundsvall.messaging.EmailAttachment;
import generated.se.sundsvall.messaging.EmailRequest;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.core.service.event.ErrandAssigned;
import se.sundsvall.rtjmanagement.documents.service.DocumentService;
import se.sundsvall.rtjmanagement.documents.service.DocumentTemplate;
import se.sundsvall.rtjmanagement.stakeholders.api.model.Stakeholder;
import se.sundsvall.rtjmanagement.stakeholders.service.StakeholderService;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.EgensotningDetailsRepository;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.model.EgensotningDetailsEntity;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.messaging.MessagingClient;
import se.sundsvall.rtjmanagement.types.egensotning.details.service.mapper.MottagningsbevisMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.MEDELPAD;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.PROVFORBUND;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.EMAIL;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.ERRAND_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.MUNICIPALITY_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.NAMESPACE;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.errand;

@ExtendWith(MockitoExtension.class)
class EgensotningMottagningsbevisListenerTest {

	private static final byte[] PDF = {
		1, 2, 3
	};

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private EgensotningDetailsRepository detailsRepository;

	@Mock
	private StakeholderService stakeholderService;

	@Mock
	private MottagningsbevisMapper mapper;

	@Mock
	private DocumentService documentService;

	@Mock
	private MessagingClient messagingClient;

	private EgensotningMottagningsbevisListener listener;

	@BeforeEach
	void setUp() {
		listener = new EgensotningMottagningsbevisListener(errandRepository, detailsRepository, stakeholderService, mapper, documentService, messagingClient, MEDELPAD);
	}

	@ParameterizedTest
	@CsvSource({
		"UNDER_MANUAL_REVIEW,", "UNDER_MANUAL_REVIEW,' '", "ONGOING,"
	})
	void firstAssignmentSendsReceipt(final String status, final String previousAssignee) {
		final var errand = errand(status);
		final var details = EgensotningDetailsEntity.create().withErrandId(ERRAND_ID);
		final var applicant = Stakeholder.create().withRole("APPLICANT").withFirstName("Testa");
		final var parameters = Map.<String, Object>of("applicantName", "Testa");
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.of(errand));
		when(detailsRepository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(details));
		when(stakeholderService.readAll(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID)).thenReturn(List.of(Stakeholder.create().withRole("BSK"), applicant));
		when(mapper.toParameters(errand, details, applicant)).thenReturn(parameters);
		when(documentService.renderPdf(DocumentTemplate.EGENSOTNING_MOTTAGNINGSBEVIS, parameters)).thenReturn(PDF);

		listener.on(event("EGENSOTNING", previousAssignee));

		final var email = ArgumentCaptor.forClass(EmailRequest.class);
		verify(messagingClient).sendEmail(eq(MUNICIPALITY_ID), email.capture());
		assertThat(email.getValue().getEmailAddress()).isEqualTo(EMAIL);
		assertThat(email.getValue().getSubject()).isEqualTo("Mottagningsbevis – ansökan om egensotning");
		assertThat(email.getValue().getMessage()).isEqualTo("Hej! Din ansökan om egensotning har tagits emot och handläggningen har påbörjats. Bifogat finns "
			+ "ditt mottagningsbevis. Du kan följa ditt ärende på Mina sidor. Hälsningar, Räddningstjänsten Medelpad.");
		assertThat(email.getValue().getSender().getName()).isEqualTo("Räddningstjänsten Medelpad");
		assertThat(email.getValue().getAttachments()).containsExactly(new EmailAttachment()
			.name("Mottagningsbevis egensotning.pdf").contentType("application/pdf").content(Base64.getEncoder().encodeToString(PDF)));
	}

	@Test
	void reassignmentDoesNotSendAnotherReceipt() {
		listener.on(event("EGENSOTNING", "bsk-0"));

		verifyNoInteractions(errandRepository, documentService, messagingClient);
	}

	@Test
	void otherErrandTypesAreIgnored() {
		listener.on(event("ANNAN_TYP", null));

		verifyNoInteractions(errandRepository, documentService, messagingClient);
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"REGISTERED", "DECIDED", "REJECTED"
	})
	void onlyErrandsForManualHandlingGetReceipt(final String status) {
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.of(errand(status)));

		listener.on(event("EGENSOTNING", null));

		verifyNoInteractions(documentService, messagingClient);
	}

	@Test
	void missingErrandIsIgnored() {
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.empty());

		listener.on(event("EGENSOTNING", null));

		verifyNoInteractions(documentService, messagingClient);
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = " ")
	void missingEmailIsSkipped(final String email) {
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.of(errand("UNDER_MANUAL_REVIEW").withApplicantEmail(email)));

		listener.on(event("EGENSOTNING", null));

		verifyNoInteractions(documentService, messagingClient);
	}

	@Test
	void documentFailureSendsNoEmailAndIsPropagatedForRetry() {
		final var errand = errand("UNDER_MANUAL_REVIEW");
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.of(errand));
		when(mapper.toParameters(errand, null, null)).thenReturn(Map.of());
		when(documentService.renderPdf(DocumentTemplate.EGENSOTNING_MOTTAGNINGSBEVIS, Map.of())).thenThrow(new IllegalStateException("nere"));

		assertThatThrownBy(() -> listener.on(event("EGENSOTNING", null))).hasMessage("nere");

		verifyNoInteractions(messagingClient);
	}

	private static ErrandAssigned event(final String typeSlug, final String previousAssignee) {
		return new ErrandAssigned(ERRAND_ID, typeSlug, MUNICIPALITY_ID, NAMESPACE, previousAssignee, "bsk-1", null, null);
	}

	@Test
	void emailNamesTheForbund() {
		final var errand = errand("ONGOING");
		when(errandRepository.findById(ERRAND_ID)).thenReturn(Optional.of(errand));
		when(mapper.toParameters(errand, null, null)).thenReturn(Map.of());
		when(documentService.renderPdf(DocumentTemplate.EGENSOTNING_MOTTAGNINGSBEVIS, Map.of())).thenReturn(PDF);

		new EgensotningMottagningsbevisListener(errandRepository, detailsRepository, stakeholderService, mapper, documentService, messagingClient, PROVFORBUND).on(event("EGENSOTNING", null));

		final var email = ArgumentCaptor.forClass(EmailRequest.class);
		verify(messagingClient).sendEmail(eq(MUNICIPALITY_ID), email.capture());
		assertThat(email.getValue().getMessage()).contains("Räddningstjänsten Provbygden").doesNotContain("Medelpad");
	}
}
