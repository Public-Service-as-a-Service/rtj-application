package se.sundsvall.rtjmanagement.types.explosivvara.application.service;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.multipart.MultipartFile;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.rtjmanagement.attachments.service.AttachmentService;
import se.sundsvall.rtjmanagement.core.api.model.Errand;
import se.sundsvall.rtjmanagement.core.service.ErrandService;
import se.sundsvall.rtjmanagement.forbund.Forbund;
import se.sundsvall.rtjmanagement.stakeholders.api.model.ContactChannel;
import se.sundsvall.rtjmanagement.stakeholders.api.model.Stakeholder;
import se.sundsvall.rtjmanagement.stakeholders.service.StakeholderService;
import se.sundsvall.rtjmanagement.types.explosivvara.application.api.model.ExplosivApplicantPerson;
import se.sundsvall.rtjmanagement.types.explosivvara.application.api.model.ExplosivVaraApplication;
import se.sundsvall.rtjmanagement.types.explosivvara.details.api.model.ExplosivVaraDetails;
import se.sundsvall.rtjmanagement.types.explosivvara.details.service.ExplosivVaraDetailsService;
import se.sundsvall.rtjmanagement.types.explosivvara.explosivgoods.api.model.ExplosivGoodsProduct;
import se.sundsvall.rtjmanagement.types.explosivvara.explosivgoods.service.ExplosivGoodsService;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.PROVFORBUND;

@ExtendWith(MockitoExtension.class)
class ExplosivVaraApplicationServiceTest {

	private static final String MUNICIPALITY_ID = "2281";
	private static final String NAMESPACE = "EXPLOSIV_VARA";
	private static final String ERRAND_ID = "errand-1";
	private static final String PROCESS = "Hantera ansökan om tillstånd för explosiv vara";

	@Mock
	private ErrandService errandService;

	@Mock
	private ExplosivVaraDetailsService detailsService;

	@Mock
	private ExplosivGoodsService productService;

	@Mock
	private StakeholderService stakeholderService;

	@Mock
	private AttachmentService attachmentService;

	@Captor
	private ArgumentCaptor<Errand> errandCaptor;

	@Captor
	private ArgumentCaptor<Stakeholder> stakeholderCaptor;

	@Spy
	private final Forbund forbund = PROVFORBUND;

	@InjectMocks
	private ExplosivVaraApplicationService service;

	@Test
	void submitStoresEverythingBeforeStartingTheProcess() {
		final var product1 = ExplosivGoodsProduct.create().withProductName("Dynamit");
		final var product2 = ExplosivGoodsProduct.create().withProductName("Annan vara");
		final MultipartFile file1 = new MockMultipartFile("files", "a.pdf", "application/pdf", new byte[] {
			1
		});
		final MultipartFile file2 = new MockMultipartFile("files", "b.pdf", "application/pdf", new byte[] {
			2
		});
		final var application = application()
			.withTypAvHantering("STORAGE")
			.withAnlaggningTyp("NEW")
			.withProxy(true)
			.withFastighetsbeteckning("Norra Provköping 1:23")
			.withHandlingLocationAddress("Testgatan 1")
			.withHandlingLocationZipCode("85230")
			.withHandlingLocationCity("Teststad")
			.withProducts(List.of(product1, product2));
		when(errandService.createErrand(eq(MUNICIPALITY_ID), eq(NAMESPACE), any())).thenReturn(ERRAND_ID);

		assertThat(service.submit(MUNICIPALITY_ID, NAMESPACE, application, List.of(file1, file2))).isEqualTo(ERRAND_ID);

		final var expectedDetails = ExplosivVaraDetails.create()
			.withTypAvHantering("STORAGE")
			.withAnlaggningTyp("NEW")
			.withProxy(true)
			.withFastighetsbeteckning("Norra Provköping 1:23")
			.withHandlingLocationAddress("Testgatan 1")
			.withHandlingLocationZipCode("85230")
			.withHandlingLocationCity("Teststad");
		final var order = inOrder(errandService, detailsService, productService, stakeholderService, attachmentService);
		order.verify(errandService).createErrand(eq(MUNICIPALITY_ID), eq(NAMESPACE), any());
		order.verify(detailsService).upsert(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, expectedDetails);
		order.verify(productService).create(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, product1);
		order.verify(productService).create(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, product2);
		order.verify(stakeholderService).create(eq(MUNICIPALITY_ID), eq(NAMESPACE), eq(ERRAND_ID), any());
		order.verify(attachmentService).createAttachment(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, file1, "OTHER");
		order.verify(attachmentService).createAttachment(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, file2, "OTHER");
		order.verify(errandService).startProcess(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, PROCESS, Map.of("lansstyrelse", "Länsstyrelsen i Norra Provlän"));
		verifyNoMoreInteractions(errandService, detailsService, productService, stakeholderService, attachmentService);
	}

	@Test
	void errandGetsApplicationDataButNoProcess() {
		final var errand = submitAndCaptureErrand(application()
			.withTitle("Egen titel")
			.withDescription("Fritext")
			.withPriority("HIGH")
			.withReporterUserId("anmalare")
			.withAssignedUserId("handlaggare"));

		// processDefinitionName måste vara tomt, annars startar processen innan uppgifterna är sparade.
		assertThat(errand).isEqualTo(Errand.create()
			.withTypeSlug("EXPLOSIV_VARA")
			.withTitle("Egen titel")
			.withStatus("REGISTERED")
			.withDescription("Fritext")
			.withPriority("HIGH")
			.withReporterUserId("anmalare")
			.withAssignedUserId("handlaggare")
			.withApplicantEmail("kontakt@example.com"));
		assertThat(errand.getProcessDefinitionName()).isNull();
	}

	@ParameterizedTest
	@NullAndEmptySource
	@ValueSource(strings = "  ")
	void errandGetsDefaultTitleWhenTitleIsMissing(final String title) {
		assertThat(submitAndCaptureErrand(application().withTitle(title)).getTitle()).isEqualTo("Ansökan om tillstånd för explosiv vara");
	}

	@Test
	void applicantIsStoredAsOrganization() {
		assertThat(submitAndCaptureStakeholders(application()
			.withCompanyAddress("Testgatan 1")
			.withCompanyZipCode("85230")
			.withCompanyCity("Teststad"))).containsExactly(Stakeholder.create()
				.withRole("APPLICANT")
				.withExternalId("5560000000")
				.withExternalIdType("ORGANIZATION")
				.withOrganizationName("Testbolaget AB")
				.withAddress("Testgatan 1")
				.withZipCode("85230")
				.withCity("Teststad")
				.withContactChannels(List.of(channel("Email", "kontakt@example.com"))));
	}

	@ParameterizedTest
	@NullAndEmptySource
	@ValueSource(strings = "  ")
	void applicantWithoutEmailHasNoContactChannels(final String email) {
		assertThat(submitAndCaptureStakeholders(application().withApplicantEmail(email)))
			.singleElement().extracting(Stakeholder::getContactChannels).isNull();
	}

	@Test
	void contactPersonIsStoredWithAllContactChannels() {
		assertThat(submitAndCaptureStakeholders(application()
			.withContactPersonName("Kim Testsson")
			.withContactPersonEmail("kim@example.com")
			.withContactPersonPhone("+46700000000"))).last().isEqualTo(Stakeholder.create()
				.withRole("CONTACT_PERSON")
				.withFirstName("Kim Testsson")
				.withContactChannels(List.of(channel("Email", "kim@example.com"), channel("Phone", "+46700000000"))));
	}

	@Test
	void contactPersonWithOnlyNameHasNoContactChannels() {
		assertThat(submitAndCaptureStakeholders(application().withContactPersonName("Kim Testsson")))
			.last().isEqualTo(Stakeholder.create().withRole("CONTACT_PERSON").withFirstName("Kim Testsson"));
	}

	@ParameterizedTest
	@CsvSource({
		"kim@example.com,,Email", ",+46700000000,Phone"
	})
	void contactPersonIsStoredWithSingleContactChannel(final String email, final String phone, final String expectedKey) {
		final var stakeholders = submitAndCaptureStakeholders(application().withContactPersonEmail(email).withContactPersonPhone(phone));

		assertThat(stakeholders).extracting(Stakeholder::getRole).containsExactly("APPLICANT", "CONTACT_PERSON");
		assertThat(stakeholders.getLast().getContactChannels()).extracting(ContactChannel::getKey).containsExactly(expectedKey);
	}

	@Test
	void blankContactPersonIsNotStored() {
		assertThat(submitAndCaptureStakeholders(application().withContactPersonName(" ").withContactPersonEmail("").withContactPersonPhone(" ")))
			.extracting(Stakeholder::getRole).containsExactly("APPLICANT");
	}

	@Test
	void personsAreStoredWithTheirOwnRole() {
		final var stakeholders = submitAndCaptureStakeholders(application().withPersons(List.of(
			ExplosivApplicantPerson.create().withRole("RESPONSIBLE_PERSON").withFirstName("Kim").withLastName("Testsson").withPersonnummer("191212121212")
				.withEmail("kim@example.com").withPhone("+46700000000"),
			ExplosivApplicantPerson.create().withRole("PARTICIPANT").withFirstName("Alex").withLastName("Provsson").withPersonnummer("190101012383"),
			ExplosivApplicantPerson.create().withRole("SIGNIFICANT_INFLUENCE").withFirstName("Robin").withLastName("Exempelsson"))));

		assertThat(stakeholders).hasSize(4).endsWith(
			Stakeholder.create().withRole("RESPONSIBLE_PERSON").withExternalId("191212121212").withExternalIdType("PERSON")
				.withFirstName("Kim").withLastName("Testsson")
				.withContactChannels(List.of(channel("Email", "kim@example.com"), channel("Phone", "+46700000000"))),
			Stakeholder.create().withRole("PARTICIPANT").withExternalId("190101012383").withExternalIdType("PERSON")
				.withFirstName("Alex").withLastName("Provsson"),
			Stakeholder.create().withRole("SIGNIFICANT_INFLUENCE").withExternalIdType("PERSON")
				.withFirstName("Robin").withLastName("Exempelsson"));
	}

	@Test
	void submitWithoutListsStillStartsProcess() {
		when(errandService.createErrand(eq(MUNICIPALITY_ID), eq(NAMESPACE), any())).thenReturn(ERRAND_ID);

		assertThat(service.submit(MUNICIPALITY_ID, NAMESPACE, application(), null)).isEqualTo(ERRAND_ID);

		verifyNoInteractions(productService, attachmentService);
		verify(errandService).startProcess(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, PROCESS, Map.of("lansstyrelse", "länsstyrelsen i det län där fastigheten ligger"));
	}

	@Test
	void processIsNotStartedWhenAStepFails() {
		final var application = application().withProducts(List.of(ExplosivGoodsProduct.create()));
		final var problem = Problem.valueOf(BAD_REQUEST, "fel");
		when(errandService.createErrand(eq(MUNICIPALITY_ID), eq(NAMESPACE), any())).thenReturn(ERRAND_ID);
		doThrow(problem).when(productService).create(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, application.getProducts().getFirst());

		assertThatThrownBy(() -> service.submit(MUNICIPALITY_ID, NAMESPACE, application, List.of())).isSameAs(problem);

		verify(errandService, never()).startProcess(any(), any(), any(), any(), any());
	}

	private Errand submitAndCaptureErrand(final ExplosivVaraApplication application) {
		when(errandService.createErrand(eq(MUNICIPALITY_ID), eq(NAMESPACE), errandCaptor.capture())).thenReturn(ERRAND_ID);
		service.submit(MUNICIPALITY_ID, NAMESPACE, application, List.of());
		return errandCaptor.getValue();
	}

	private List<Stakeholder> submitAndCaptureStakeholders(final ExplosivVaraApplication application) {
		when(errandService.createErrand(eq(MUNICIPALITY_ID), eq(NAMESPACE), any())).thenReturn(ERRAND_ID);
		service.submit(MUNICIPALITY_ID, NAMESPACE, application, List.of());
		verify(stakeholderService, atLeastOnce()).create(eq(MUNICIPALITY_ID), eq(NAMESPACE), eq(ERRAND_ID), stakeholderCaptor.capture());
		return stakeholderCaptor.getAllValues();
	}

	private static ContactChannel channel(final String key, final String value) {
		return ContactChannel.create().withKey(key).withValue(value);
	}

	private static ExplosivVaraApplication application() {
		return ExplosivVaraApplication.create()
			.withApplicantEmail("kontakt@example.com")
			.withOrganizationNumber("5560000000")
			.withCompanyName("Testbolaget AB");
	}
}
