package se.sundsvall.rtjmanagement.types.egensotning.application.service;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.rtjmanagement.attachments.service.AttachmentService;
import se.sundsvall.rtjmanagement.core.api.model.Errand;
import se.sundsvall.rtjmanagement.core.service.ErrandService;
import se.sundsvall.rtjmanagement.forbund.Forbund;
import se.sundsvall.rtjmanagement.stakeholders.api.model.ContactChannel;
import se.sundsvall.rtjmanagement.stakeholders.api.model.Stakeholder;
import se.sundsvall.rtjmanagement.stakeholders.service.StakeholderService;
import se.sundsvall.rtjmanagement.types.egensotning.application.api.model.EgensotningApplication;
import se.sundsvall.rtjmanagement.types.egensotning.details.api.model.EgensotningDetails;
import se.sundsvall.rtjmanagement.types.egensotning.details.service.EgensotningDetailsService;
import se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.api.model.Sotningsobjekt;
import se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.service.SotningsobjektService;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.MEDELPAD;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.EMAIL;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.ERRAND_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.FASTIGHET;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.MUNICIPALITY_ID;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.NAMESPACE;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.PERSONNUMMER;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.assertProblem;

@ExtendWith(MockitoExtension.class)
class EgensotningApplicationServiceTest {

	private static final MockMultipartFile BRANDSKYDD = new MockMultipartFile("brandskyddskontroll", new byte[] {
		1
	});
	private static final MockMultipartFile INTYG = new MockMultipartFile("utbildningsintyg", new byte[] {
		2
	});

	@Mock
	private ErrandService errandService;

	@Mock
	private EgensotningDetailsService detailsService;

	@Mock
	private SotningsobjektService sotningsobjektService;

	@Mock
	private StakeholderService stakeholderService;

	@Mock
	private AttachmentService attachmentService;

	@Mock
	private EgensotningPropertyValidator propertyValidator;

	@Spy
	private final Forbund forbund = MEDELPAD;

	@InjectMocks
	private EgensotningApplicationService service;

	@Captor
	private ArgumentCaptor<Errand> errandCaptor;

	@Captor
	private ArgumentCaptor<Stakeholder> stakeholderCaptor;

	@Test
	void submitStoresEverythingBeforeProcessStarts() {
		final var panna = Sotningsobjekt.create().withTyp("Värmepanna");
		final var kamin = Sotningsobjekt.create().withTyp("Kamin");
		when(errandService.createErrand(eq(MUNICIPALITY_ID), eq(NAMESPACE), any(Errand.class))).thenReturn(ERRAND_ID);

		final var result = service.submit(MUNICIPALITY_ID, NAMESPACE, application(List.of(panna, kamin)), BRANDSKYDD, INTYG);

		assertThat(result).isEqualTo(ERRAND_ID);
		// Ordningen är viktig: verifieringen i processen läser ansökningsdata direkt vid start.
		final var order = inOrder(propertyValidator, errandService, detailsService, sotningsobjektService, stakeholderService, attachmentService);
		order.verify(propertyValidator).assertValid(FASTIGHET);
		order.verify(errandService).createErrand(eq(MUNICIPALITY_ID), eq(NAMESPACE), errandCaptor.capture());
		order.verify(detailsService).upsert(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, EgensotningDetails.create()
			.withPersonnummer(PERSONNUMMER)
			.withFastighetsbeteckning(FASTIGHET)
			.withPropertyAddress("Testgatan 1")
			.withOwnsProperty(false)
			.withOwnershipMotivation("Arrenderar")
			.withAppliesForOtherProperty(true));
		order.verify(sotningsobjektService).create(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, panna);
		order.verify(sotningsobjektService).create(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, kamin);
		order.verify(stakeholderService).create(eq(MUNICIPALITY_ID), eq(NAMESPACE), eq(ERRAND_ID), stakeholderCaptor.capture());
		order.verify(attachmentService).createAttachment(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, BRANDSKYDD, "BRANDSKYDDSKONTROLL");
		order.verify(attachmentService).createAttachment(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, INTYG, "UTBILDNINGSINTYG");
		order.verify(errandService).startProcess(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, "Hantera ansökan om egensotning", Map.of("lansstyrelse", "Länsstyrelsen i Västernorrlands län"));
		order.verifyNoMoreInteractions();

		assertThat(errandCaptor.getValue()).isEqualTo(Errand.create()
			.withTypeSlug("EGENSOTNING")
			.withTitle("Min ansökan")
			.withStatus("REGISTERED")
			.withDescription("Beskrivning")
			.withPriority("HIGH")
			.withReporterUserId("medborgare-1")
			.withAssignedUserId("bsk-1")
			.withApplicantEmail(EMAIL));
		assertThat(stakeholderCaptor.getValue()).isEqualTo(Stakeholder.create()
			.withRole("APPLICANT")
			.withExternalId(PERSONNUMMER)
			.withExternalIdType("PERSON")
			.withFirstName("Testa")
			.withLastName("Testsson")
			.withAddress("Hemgatan 2")
			.withZipCode("85000")
			.withCity("Sundsvall")
			.withCountry("SE")
			.withContactChannels(List.of(
				ContactChannel.create().withKey("Email").withValue(EMAIL),
				ContactChannel.create().withKey("Phone").withValue("+46701740605"))));
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = " ")
	void missingOptionalValues(final String blank) {
		final var application = EgensotningApplication.create();
		application.setTitle(blank);
		application.setApplicantEmail(blank);
		application.setApplicantPhone(blank);
		when(errandService.createErrand(eq(MUNICIPALITY_ID), eq(NAMESPACE), any(Errand.class))).thenReturn(ERRAND_ID);

		service.submit(MUNICIPALITY_ID, NAMESPACE, application, BRANDSKYDD, INTYG);

		verify(errandService).createErrand(eq(MUNICIPALITY_ID), eq(NAMESPACE), errandCaptor.capture());
		assertThat(errandCaptor.getValue().getTitle()).isEqualTo("Ansökan om egensotning");
		verify(stakeholderService).create(eq(MUNICIPALITY_ID), eq(NAMESPACE), eq(ERRAND_ID), stakeholderCaptor.capture());
		assertThat(stakeholderCaptor.getValue().getContactChannels()).isNull();
		verifyNoInteractions(sotningsobjektService);
	}

	@Test
	void nothingIsCreatedWhenPropertyIsInWrongDistrict() {
		doThrow(Problem.valueOf(BAD_REQUEST, "fel område")).when(propertyValidator).assertValid(FASTIGHET);

		assertProblem(() -> service.submit(MUNICIPALITY_ID, NAMESPACE, application(List.of()), BRANDSKYDD, INTYG), BAD_REQUEST, "fel område");

		verifyNoInteractions(errandService, detailsService, sotningsobjektService, stakeholderService, attachmentService);
	}

	@Test
	void processIsNotStartedWhenAttachmentFails() {
		when(errandService.createErrand(eq(MUNICIPALITY_ID), eq(NAMESPACE), any(Errand.class))).thenReturn(ERRAND_ID);
		when(attachmentService.createAttachment(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, BRANDSKYDD, "BRANDSKYDDSKONTROLL")).thenThrow(Problem.valueOf(CONFLICT, "stopp"));

		assertProblem(() -> service.submit(MUNICIPALITY_ID, NAMESPACE, application(List.of()), BRANDSKYDD, INTYG), CONFLICT, "stopp");

		verify(errandService, never()).startProcess(any(), any(), any(), any(), any());
	}

	private static EgensotningApplication application(final List<Sotningsobjekt> objekt) {
		final var application = EgensotningApplication.create();
		application.setTitle("Min ansökan");
		application.setDescription("Beskrivning");
		application.setPriority("HIGH");
		application.setReporterUserId("medborgare-1");
		application.setAssignedUserId("bsk-1");
		application.setApplicantEmail(EMAIL);
		application.setPersonnummer(PERSONNUMMER);
		application.setFastighetsbeteckning(FASTIGHET);
		application.setPropertyAddress("Testgatan 1");
		application.setOwnsProperty(false);
		application.setOwnershipMotivation("Arrenderar");
		application.setAppliesForOtherProperty(true);
		application.setApplicantFirstName("Testa");
		application.setApplicantLastName("Testsson");
		application.setApplicantAddress("Hemgatan 2");
		application.setApplicantZipCode("85000");
		application.setApplicantCity("Sundsvall");
		application.setApplicantCountry("SE");
		application.setApplicantPhone("+46701740605");
		application.setSotningsobjekt(objekt);
		return application;
	}
}
