package se.sundsvall.rtjmanagement.types.egensotning.details.service;

import generated.eneo.AskAssistant;
import generated.eneo.AskResponse;
import generated.eneo.FilePublic;
import java.sql.Blob;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import javax.sql.rowset.serial.SerialBlob;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.multipart.MultipartFile;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.rtjmanagement.attachments.integration.db.AttachmentRepository;
import se.sundsvall.rtjmanagement.attachments.integration.db.model.AttachmentDataEntity;
import se.sundsvall.rtjmanagement.attachments.integration.db.model.AttachmentEntity;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.stakeholders.api.model.Stakeholder;
import se.sundsvall.rtjmanagement.stakeholders.service.StakeholderService;
import se.sundsvall.rtjmanagement.types.egensotning.details.api.model.DocumentValidationResult;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.EgensotningDetailsRepository;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.model.EgensotningDetailsEntity;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.eneo.EneoIntegration;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.eneo.EneoProperties;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.BAD_GATEWAY;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.ERRAND_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.FASTIGHET;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.MUNICIPALITY_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.NAMESPACE;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.PERSONNUMMER;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.assertProblem;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.errand;

@ExtendWith(MockitoExtension.class)
class EgensotningDocumentValidationServiceTest {

	private static final UUID BRAND_ASSISTANT = new UUID(0, 1);
	private static final UUID INTYG_ASSISTANT = new UUID(0, 2);
	private static final UUID BRAND_FILE = new UUID(1, 1);
	private static final UUID INTYG_FILE = new UUID(1, 2);
	private static final String APPROVED = """
		{"valid": true, "documentTypeOk": true, "identityMatch": true, "reason": "Ser bra ut"}""";

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private EgensotningDetailsRepository detailsRepository;

	@Mock
	private AttachmentRepository attachmentRepository;

	@Mock
	private StakeholderService stakeholderService;

	@Mock
	private EneoIntegration eneoIntegration;

	private EgensotningDocumentValidationService service;
	private EgensotningDetailsEntity details;

	@BeforeEach
	void setUp() {
		final var properties = new EneoProperties("http://eneo", "nyckel", null, new EneoProperties.Assistants(BRAND_ASSISTANT, INTYG_ASSISTANT), null, 1, 1);
		service = new EgensotningDocumentValidationService(errandRepository, detailsRepository, attachmentRepository, stakeholderService, eneoIntegration, properties);
		details = EgensotningDetailsEntity.create().withErrandId(ERRAND_ID).withPersonnummer(PERSONNUMMER).withFastighetsbeteckning(FASTIGHET).withPropertyAddress("Testgatan 1");
		lenient().when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, NAMESPACE, MUNICIPALITY_ID)).thenReturn(Optional.of(errand("REGISTERED")));
	}

	@Test
	void bothDocumentsApproved() throws Exception {
		completeErrand();
		eneoAnswers(APPROVED, APPROVED);

		final var result = service.validateDocuments(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID);

		assertThat(result).isEqualTo(DocumentValidationResult.create().withValid(true).withDocumentTypeOk(true).withIdentityMatch(true)
			.withReason("Brandskyddskontroll: Ser bra ut | Utbildningsintyg: Ser bra ut"));
		verify(detailsRepository).save(details);
		assertThat(details.getDocumentsValid()).isTrue();
		assertThat(details.getDocumentValidationDetail()).isEqualTo(result.getReason());
		assertThat(details.getDocumentValidatedAt()).isNotNull();
		// Uppladdade filer innehåller personuppgifter och ska alltid tas bort.
		verify(eneoIntegration).deleteFile(BRAND_FILE);
		verify(eneoIntegration).deleteFile(INTYG_FILE);
	}

	@Test
	void eachAssistantOnlyGetsTheIdentityFieldsItsDocumentContains() throws Exception {
		completeErrand();
		eneoAnswers(APPROVED, APPROVED);

		service.validateDocuments(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID);

		final var brand = question(BRAND_ASSISTANT);
		assertThat(brand.getFiles()).containsExactly(BRAND_FILE);
		assertThat(brand.getQuestion())
			.contains("Förväntad dokumenttyp: brandskyddskontrollintyg", "- Namn: Testa Testsson", "- Fastighet: " + FASTIGHET, "- Adress: Testgatan 1", "innehåller normalt inte personnummer")
			.doesNotContain(PERSONNUMMER, "- Personnummer");
		final var intyg = question(INTYG_ASSISTANT);
		assertThat(intyg.getFiles()).containsExactly(INTYG_FILE);
		assertThat(intyg.getQuestion())
			.contains("Förväntad dokumenttyp: utbildningsintyg", "- Namn: Testa Testsson", "- Personnummer: " + PERSONNUMMER, "innehåller normalt inte fastighet/adress")
			.doesNotContain(FASTIGHET, "- Fastighet", "- Adress");
		final var files = ArgumentCaptor.forClass(MultipartFile.class);
		verify(eneoIntegration, times(2)).uploadFile(files.capture());
		assertThat(files.getAllValues()).extracting(MultipartFile::getContentType).containsOnly("application/pdf");
		assertThat(files.getAllValues().getFirst().getBytes()).asString().isEqualTo("brand");
	}

	@Test
	void oneRejectedDocumentMakesTheResultInvalid() throws Exception {
		completeErrand();
		eneoAnswers(APPROVED, """
			{"valid": false, "documentTypeOk": true, "identityMatch": false}""");

		assertThat(service.validateDocuments(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID)).isEqualTo(DocumentValidationResult.create()
			.withValid(false).withDocumentTypeOk(true).withIdentityMatch(false).withReason("Brandskyddskontroll: Ser bra ut | Utbildningsintyg: -"));
		assertThat(details.getDocumentsValid()).isFalse();
	}

	@Test
	void answerWrappedInTextIsParsed() throws Exception {
		completeErrand();
		eneoAnswers("Här är svaret:\n```json\n" + APPROVED + "\n```\nHoppas det hjälper!", """
			{"valid": true, "documentTypeOk": true, "identityMatch": true, "reason": "Ok", "okäntFält": 1}""");

		assertThat(service.validateDocuments(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID).getValid()).isTrue();
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = {
		"", "Dokumentet ser bra ut", "} fel ordning {", "{\"valid\": tru", "{trasig json}", "{\"valid\": \"kanske\"}"
	})
	void unreadableAnswerGoesToManualReview(final String answer) throws Exception {
		completeErrand();
		eneoAnswers(answer, APPROVED);

		final var result = service.validateDocuments(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID);

		assertThat(result.getValid()).isFalse();
		assertThat(result.getDocumentTypeOk()).isFalse();
		assertThat(result.getReason()).contains("Brandskyddskontroll: Eneo returnerade ett svar som inte kunde tolkas").contains("Utbildningsintyg: Ser bra ut");
		verify(eneoIntegration).deleteFile(BRAND_FILE);
	}

	@Test
	void answerWithoutVerdictIsNotApproved() throws Exception {
		completeErrand();
		eneoAnswers("{}", APPROVED);

		assertThat(service.validateDocuments(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID).getValid()).isFalse();
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"\"documentTypeOk\": false, \"identityMatch\": true", "\"documentTypeOk\": true, \"identityMatch\": false", "\"documentTypeOk\": true"
	})
	void contradictoryAnswerIsNotApproved(final String checks) throws Exception {
		completeErrand();
		eneoAnswers("{\"valid\": true, " + checks + ", \"reason\": \"Ser bra ut\"}", APPROVED);

		final var result = service.validateDocuments(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID);

		assertThat(result.getValid()).isFalse();
		assertThat(result.getReason()).startsWith("Brandskyddskontroll: Eneos svar är motsägelsefullt").contains("[Ser bra ut]");
	}

	@Test
	void longReasonsAreShortenedToFitTheDatabase() throws Exception {
		completeErrand();
		eneoAnswers(APPROVED.replace("Ser bra ut", "a".repeat(5000)), APPROVED.replace("Ser bra ut", "b".repeat(5000)));

		final var result = service.validateDocuments(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID);

		assertThat(result.getValid()).isTrue();
		assertThat(details.getDocumentValidationDetail()).hasSizeLessThanOrEqualTo(2048).contains("aaa… | Utbildningsintyg: bbb").endsWith("b…");
	}

	@Test
	void emptyResponsesGoToManualReview() throws Exception {
		completeErrand();
		when(eneoIntegration.uploadFile(any())).thenReturn(null, new FilePublic().id(INTYG_FILE));
		when(eneoIntegration.askAssistant(eq(INTYG_ASSISTANT), any())).thenReturn(null);

		final var result = service.validateDocuments(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID);

		assertThat(result.getValid()).isFalse();
		assertThat(result.getReason()).contains("Brandskyddskontroll: Kunde inte validera", "Utbildningsintyg: Kunde inte validera");
		assertThat(details.getDocumentsValid()).isFalse();
		verify(eneoIntegration).deleteFile(INTYG_FILE);
	}

	@Test
	void eneoFailureGoesToManualReviewAndFilesAreStillDeleted() throws Exception {
		completeErrand();
		eneoAcceptsFiles();
		when(eneoIntegration.askAssistant(eq(BRAND_ASSISTANT), any())).thenThrow(Problem.valueOf(BAD_GATEWAY, "Eneo nere"));
		when(eneoIntegration.askAssistant(eq(INTYG_ASSISTANT), any())).thenReturn(new AskResponse().answer(APPROVED));

		final var result = service.validateDocuments(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID);

		assertThat(result.getValid()).isFalse();
		assertThat(result.getReason()).contains("Kunde inte validera dokumentet mot Eneo", "Eneo nere", "Utbildningsintyg: Ser bra ut");
		assertThat(details.getDocumentsValid()).isFalse();
		verify(eneoIntegration).deleteFile(BRAND_FILE);
		verify(eneoIntegration).deleteFile(INTYG_FILE);
	}

	@Test
	void failedUploadHasNothingToDelete() throws Exception {
		completeErrand();
		when(eneoIntegration.uploadFile(any())).thenThrow(Problem.valueOf(BAD_GATEWAY, "Eneo nere"));

		assertThat(service.validateDocuments(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID).getValid()).isFalse();

		verify(eneoIntegration, never()).askAssistant(any(), any());
		verify(eneoIntegration, never()).deleteFile(any());
	}

	@Test
	void unreadableAttachmentGoesToManualReview() throws Exception {
		final var blob = mock(Blob.class);
		when(blob.getBinaryStream()).thenThrow(new SQLException("trasig"));
		when(detailsRepository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(details));
		when(attachmentRepository.findByErrandId(ERRAND_ID)).thenReturn(List.of(attachment("BRANDSKYDDSKONTROLL", blob), attachment("UTBILDNINGSINTYG", blob)));

		final var result = service.validateDocuments(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID);

		assertThat(result.getValid()).isFalse();
		assertThat(result.getReason()).contains("Could not read attachment 'id-BRANDSKYDDSKONTROLL'", "Could not read attachment 'id-UTBILDNINGSINTYG'");
		verifyNoInteractions(eneoIntegration);
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"BRANDSKYDDSKONTROLL", "UTBILDNINGSINTYG", "ANNAT"
	})
	void missingAttachmentGoesToManualReviewWithoutCallingEneo(final String onlyCategory) throws Exception {
		when(detailsRepository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(details));
		when(attachmentRepository.findByErrandId(ERRAND_ID)).thenReturn(List.of(attachment(onlyCategory, new SerialBlob("x".getBytes()))));

		final var result = service.validateDocuments(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID);

		assertThat(result.getValid()).isFalse();
		assertThat(result.getReason()).startsWith("Båda bilagorna");
		verify(detailsRepository).save(details);
		assertThat(details.getDocumentsValid()).isFalse();
		verifyNoInteractions(eneoIntegration);
	}

	@Test
	void unknownApplicantAndMissingDetails() throws Exception {
		completeErrand();
		eneoAnswers(APPROVED, APPROVED);
		when(detailsRepository.findByErrandId(ERRAND_ID)).thenReturn(Optional.empty());
		when(stakeholderService.readAll(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID)).thenReturn(List.of(Stakeholder.create().withRole("BSK").withFirstName("Kontroll"), Stakeholder.create().withRole("APPLICANT")));

		service.validateDocuments(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID);

		assertThat(question(BRAND_ASSISTANT).getQuestion()).contains("- Namn: (okänt)", "- Fastighet: (okänt)", "- Adress: (okänt)");
		assertThat(question(INTYG_ASSISTANT).getQuestion()).contains("- Namn: (okänt)", "- Personnummer: (okänt)");
		verify(detailsRepository, never()).save(any());
	}

	@Test
	void missingErrand() {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, NAMESPACE, MUNICIPALITY_ID)).thenReturn(Optional.empty());

		assertProblem(() -> service.validateDocuments(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID), NOT_FOUND, ERRAND_ID);
		verifyNoInteractions(eneoIntegration, detailsRepository);
	}

	@Test
	void wrongErrandType() {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, NAMESPACE, MUNICIPALITY_ID)).thenReturn(Optional.of(errand("REGISTERED").withTypeSlug("ANNAN_TYP")));

		assertProblem(() -> service.validateDocuments(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID), BAD_REQUEST, "ANNAN_TYP");
		verifyNoInteractions(eneoIntegration, detailsRepository);
	}

	private void completeErrand() throws SQLException {
		when(detailsRepository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(details));
		when(attachmentRepository.findByErrandId(ERRAND_ID)).thenReturn(List.of(
			attachment("UTBILDNINGSINTYG", new SerialBlob("intyg".getBytes())),
			attachment("BRANDSKYDDSKONTROLL", new SerialBlob("brand".getBytes()))));
		when(stakeholderService.readAll(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID)).thenReturn(List.of(
			Stakeholder.create().withRole("BSK").withFirstName("Kontroll").withLastName("Kontrollsson"),
			Stakeholder.create().withRole("APPLICANT").withFirstName("Testa").withLastName("Testsson")));
	}

	private void eneoAnswers(final String brandAnswer, final String intygAnswer) {
		eneoAcceptsFiles();
		when(eneoIntegration.askAssistant(eq(BRAND_ASSISTANT), any())).thenReturn(new AskResponse().answer(brandAnswer));
		when(eneoIntegration.askAssistant(eq(INTYG_ASSISTANT), any())).thenReturn(new AskResponse().answer(intygAnswer));
	}

	private void eneoAcceptsFiles() {
		when(eneoIntegration.uploadFile(argThat(file -> file != null && "BRANDSKYDDSKONTROLL.pdf".equals(file.getOriginalFilename())))).thenReturn(new FilePublic().id(BRAND_FILE));
		when(eneoIntegration.uploadFile(argThat(file -> file != null && "UTBILDNINGSINTYG.pdf".equals(file.getOriginalFilename())))).thenReturn(new FilePublic().id(INTYG_FILE));
	}

	private AskAssistant question(final UUID assistant) {
		final var captor = ArgumentCaptor.forClass(AskAssistant.class);
		verify(eneoIntegration).askAssistant(eq(assistant), captor.capture());
		return captor.getValue();
	}

	private static AttachmentEntity attachment(final String category, final Blob content) {
		return AttachmentEntity.create().withId("id-" + category).withCategory(category).withFileName(category + ".pdf").withMimeType("application/pdf")
			.withAttachmentData(AttachmentDataEntity.create().withFile(content));
	}
}
