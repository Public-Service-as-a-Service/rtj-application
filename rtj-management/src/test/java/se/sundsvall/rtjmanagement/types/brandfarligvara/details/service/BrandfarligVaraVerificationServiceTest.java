package se.sundsvall.rtjmanagement.types.brandfarligvara.details.service;

import java.util.List;
import java.util.Optional;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import se.sundsvall.dept44.problem.ThrowableProblem;
import se.sundsvall.rtjmanagement.attachments.integration.db.AttachmentRepository;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.core.integration.db.model.ErrandEntity;
import se.sundsvall.rtjmanagement.types.brandfarligvara.details.integration.db.BrandfarligVaraDetailsRepository;
import se.sundsvall.rtjmanagement.types.brandfarligvara.details.integration.db.model.BrandfarligVaraDetailsEntity;
import se.sundsvall.rtjmanagement.types.brandfarligvara.hazardousgoods.integration.db.HazardousGoodsProductRepository;
import se.sundsvall.rtjmanagement.types.brandfarligvara.hazardousgoods.integration.db.model.HazardousGoodsProductEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.MEDELPAD;

@ExtendWith(MockitoExtension.class)
class BrandfarligVaraVerificationServiceTest {

	private static final String MUNICIPALITY_ID = "2281";
	private static final String NAMESPACE = "BRANDFARLIG_VARA";
	private static final String ERRAND_ID = "errand-1";
	private static final HazardousGoodsProductEntity PRODUCT = HazardousGoodsProductEntity.create().withProductName("Aspen 4");

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private BrandfarligVaraDetailsRepository detailsRepository;

	@Mock
	private HazardousGoodsProductRepository productRepository;

	@Mock
	private AttachmentRepository attachmentRepository;

	private BrandfarligVaraVerificationService service;

	@BeforeEach
	void setUp() {
		service = new BrandfarligVaraVerificationService(errandRepository, detailsRepository, productRepository, attachmentRepository, MEDELPAD);
	}

	@Test
	void completeApplicationNeedsManualReview() {
		givenApplication("Testby 1:23", true, true);

		final var result = service.verify(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID);

		// Tillstånd får aldrig beviljas automatiskt, inte ens när allt är komplett.
		assertThat(result.getOutcome()).isEqualTo("NEEDS_MANUAL_REVIEW");
		assertThat(result.getSupplementReason()).isNull();
		assertThat(result.getBilagaPresent()).isTrue();
		assertThat(result.getProductsPresent()).isTrue();
		assertThat(result.getDecisionDescription()).contains("Hanteringsplats: Testby 1:23.", "Aspen 4");
	}

	@ParameterizedTest
	@CsvSource(delimiter = '|', nullValues = "null", textBlock = """
		null        | true  | true  | uppgifter om hanteringsplats
		Testby 1:23 | false | true  | minst en brandfarlig vara
		Testby 1:23 | true  | false | bilaga (t.ex. riskutredning, situationsplan)
		Testby 1:23 | false | false | minst en brandfarlig vara, bilaga (t.ex. riskutredning, situationsplan)
		null        | false | false | uppgifter om hanteringsplats, minst en brandfarlig vara, bilaga (t.ex. riskutredning, situationsplan)
		""")
	void incompleteApplicationNeedsSupplement(final String fastighet, final boolean products, final boolean bilaga, final String expectedReason) {
		givenApplication(fastighet, products, bilaga);

		final var result = service.verify(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID);

		assertThat(result.getOutcome()).isEqualTo("NEEDS_SUPPLEMENT");
		assertThat(result.getSupplementReason()).isEqualTo(expectedReason);
		assertThat(result.getProductsPresent()).isEqualTo(products);
		assertThat(result.getBilagaPresent()).isEqualTo(bilaga);
	}

	@ParameterizedTest
	@NullAndEmptySource
	@ValueSource(strings = "  ")
	void detailsWithoutFastighetsbeteckningNeedsSupplement(final String fastighet) {
		givenApplication(null, true, true);
		when(detailsRepository.findByErrandId(ERRAND_ID)).thenReturn(Optional.of(BrandfarligVaraDetailsEntity.create().withFastighetsbeteckning(fastighet)));

		final var result = service.verify(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID);

		assertThat(result.getOutcome()).isEqualTo("NEEDS_SUPPLEMENT");
		assertThat(result.getSupplementReason()).isEqualTo("uppgifter om hanteringsplats");
	}

	@Test
	void unknownErrandIsRejected() {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, NAMESPACE, MUNICIPALITY_ID)).thenReturn(Optional.empty());

		assertProblem(() -> service.verify(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID), NOT_FOUND, "No errand", ERRAND_ID, NAMESPACE, MUNICIPALITY_ID);

		verifyNoInteractions(detailsRepository, productRepository, attachmentRepository);
	}

	@Test
	void errandOfOtherTypeIsRejected() {
		givenErrand("EXPLOSIV_VARA");

		assertProblem(() -> service.verify(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID), BAD_REQUEST, ERRAND_ID, "'EXPLOSIV_VARA'", "'BRANDFARLIG_VARA'");

		verifyNoInteractions(detailsRepository, productRepository, attachmentRepository);
	}

	private void givenApplication(final String fastighet, final boolean products, final boolean bilaga) {
		givenErrand("BRANDFARLIG_VARA");
		when(detailsRepository.findByErrandId(ERRAND_ID))
			.thenReturn(Optional.ofNullable(fastighet).map(f -> BrandfarligVaraDetailsEntity.create().withFastighetsbeteckning(f)));
		when(productRepository.findByErrandIdOrderByCategoryAscProductNameAsc(ERRAND_ID)).thenReturn(products ? List.of(PRODUCT) : List.of());
		when(attachmentRepository.countByErrandId(ERRAND_ID)).thenReturn(bilaga ? 1L : 0L);
	}

	private void givenErrand(final String typeSlug) {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, NAMESPACE, MUNICIPALITY_ID))
			.thenReturn(Optional.of(ErrandEntity.create().withId(ERRAND_ID).withTypeSlug(typeSlug)));
	}

	private static void assertProblem(final ThrowingCallable call, final HttpStatus status, final String... detailParts) {
		assertThatThrownBy(call).isInstanceOfSatisfying(ThrowableProblem.class, problem -> {
			assertThat(problem.getStatus()).isEqualTo(status);
			assertThat(problem.getDetail()).contains(detailParts);
		});
	}
}
