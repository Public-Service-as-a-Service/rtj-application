package se.sundsvall.rtjmanagement.types.brandfarligvara.hazardousgoods.service;

import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import se.sundsvall.dept44.problem.ThrowableProblem;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.core.integration.db.model.ErrandEntity;
import se.sundsvall.rtjmanagement.types.brandfarligvara.hazardousgoods.api.model.HazardousGoodsProduct;
import se.sundsvall.rtjmanagement.types.brandfarligvara.hazardousgoods.integration.db.HazardousGoodsProductRepository;
import se.sundsvall.rtjmanagement.types.brandfarligvara.hazardousgoods.integration.db.model.HazardousGoodsProductEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.same;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@ExtendWith(MockitoExtension.class)
class HazardousGoodsServiceTest {

	private static final String MUNICIPALITY_ID = "2281";
	private static final String NAMESPACE = "BRANDFARLIG_VARA";
	private static final String ERRAND_ID = "errand-1";
	private static final String PRODUCT_ID = "product-1";

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private HazardousGoodsProductRepository repository;

	@InjectMocks
	private HazardousGoodsService service;

	@Test
	void create() {
		givenErrand("BRANDFARLIG_VARA");
		when(repository.save(HazardousGoodsProductEntity.create().withErrandId(ERRAND_ID).withCategory("LIQUID").withProductName("Aspen 4")))
			.thenReturn(entity());

		assertThat(service.create(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, HazardousGoodsProduct.create().withCategory("LIQUID").withProductName("Aspen 4")))
			.isEqualTo(PRODUCT_ID);
	}

	@Test
	void read() {
		givenErrand("BRANDFARLIG_VARA");
		when(repository.findByErrandIdAndId(ERRAND_ID, PRODUCT_ID)).thenReturn(Optional.of(entity()));

		assertThat(service.read(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, PRODUCT_ID))
			.isEqualTo(HazardousGoodsProduct.create().withId(PRODUCT_ID).withCategory("LIQUID").withProductName("Aspen 4"));
	}

	@ParameterizedTest
	@NullAndEmptySource
	@ValueSource(strings = " ")
	void readAllWithoutFilter(final String filter) {
		givenErrand("BRANDFARLIG_VARA");
		when(repository.findByErrandIdOrderByCategoryAscProductNameAsc(ERRAND_ID)).thenReturn(List.of(entity(), entity().withId("product-2")));

		assertThat(service.readAll(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, filter)).extracting(HazardousGoodsProduct::getId).containsExactly(PRODUCT_ID, "product-2");
	}

	@Test
	void readAllWithFilter() {
		givenErrand("BRANDFARLIG_VARA");
		when(repository.findByErrandIdAndCategoryOrderByProductNameAsc(ERRAND_ID, "LIQUID")).thenReturn(List.of(entity()));

		assertThat(service.readAll(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, "LIQUID")).extracting(HazardousGoodsProduct::getId).containsExactly(PRODUCT_ID);
		verifyNoMoreInteractions(repository);
	}

	@Test
	void update() {
		final var existing = entity();
		givenErrand("BRANDFARLIG_VARA");
		when(repository.findByErrandIdAndId(ERRAND_ID, PRODUCT_ID)).thenReturn(Optional.of(existing));

		service.update(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, PRODUCT_ID, HazardousGoodsProduct.create().withProductName("Nytt namn"));

		verify(repository).save(same(existing));
		assertThat(existing).isEqualTo(entity().withProductName("Nytt namn"));
	}

	@Test
	void delete() {
		final var existing = entity();
		givenErrand("BRANDFARLIG_VARA");
		when(repository.findByErrandIdAndId(ERRAND_ID, PRODUCT_ID)).thenReturn(Optional.of(existing));

		service.delete(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, PRODUCT_ID);

		verify(repository).delete(same(existing));
	}

	@Test
	void unknownProductIsRejected() {
		givenErrand("BRANDFARLIG_VARA");
		when(repository.findByErrandIdAndId(ERRAND_ID, PRODUCT_ID)).thenReturn(Optional.empty());

		productOperations().forEach(operation -> assertProblem(operation, NOT_FOUND, "product with id '" + PRODUCT_ID + "'", ERRAND_ID));

		verify(repository, times(3)).findByErrandIdAndId(ERRAND_ID, PRODUCT_ID);
		verifyNoMoreInteractions(repository);
	}

	@Test
	void unknownErrandIsRejectedForAllOperations() {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, NAMESPACE, MUNICIPALITY_ID)).thenReturn(Optional.empty());

		allOperations().forEach(operation -> assertProblem(operation, NOT_FOUND, "No errand", ERRAND_ID, NAMESPACE, MUNICIPALITY_ID));

		verifyNoInteractions(repository);
	}

	@Test
	void errandOfOtherTypeIsRejectedForAllOperations() {
		givenErrand("EXPLOSIV_VARA");

		allOperations().forEach(operation -> assertProblem(operation, BAD_REQUEST, ERRAND_ID, "'EXPLOSIV_VARA'", "'BRANDFARLIG_VARA'"));

		verifyNoInteractions(repository);
	}

	private Stream<ThrowingCallable> allOperations() {
		return Stream.concat(productOperations(), Stream.of(
			() -> service.create(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, HazardousGoodsProduct.create()),
			() -> service.readAll(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, null)));
	}

	private Stream<ThrowingCallable> productOperations() {
		return Stream.of(
			() -> service.read(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, PRODUCT_ID),
			() -> service.update(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, PRODUCT_ID, HazardousGoodsProduct.create()),
			() -> service.delete(MUNICIPALITY_ID, NAMESPACE, ERRAND_ID, PRODUCT_ID));
	}

	private static HazardousGoodsProductEntity entity() {
		return HazardousGoodsProductEntity.create().withId(PRODUCT_ID).withErrandId(ERRAND_ID).withCategory("LIQUID").withProductName("Aspen 4");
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
