package se.sundsvall.rtjmanagement.core.integration.db.specification;

import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Path;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import se.sundsvall.rtjmanagement.core.integration.db.model.ErrandEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ErrandSpecificationTest {

	@Mock
	private Root<ErrandEntity> root;

	@Mock
	private CriteriaBuilder cb;

	@Mock
	private Predicate expected;

	@Mock
	private Path<Object> path;

	@Test
	void status() {
		when(root.get("status")).thenReturn(path);
		when(cb.equal(path, "DECIDED")).thenReturn(expected);

		assertThat(ErrandSpecification.withStatus("DECIDED").toPredicate(root, null, cb)).isSameAs(expected);
	}

	@Test
	void typeSlug() {
		when(root.get("typeSlug")).thenReturn(path);
		when(cb.equal(path, "EGENSOTNING")).thenReturn(expected);

		assertThat(ErrandSpecification.withTypeSlug("EGENSOTNING").toPredicate(root, null, cb)).isSameAs(expected);
	}

	@Test
	void missingValuesMatchEverything() {
		when(cb.conjunction()).thenReturn(expected);

		assertThat(ErrandSpecification.withStatus(null).toPredicate(root, null, cb)).isSameAs(expected);
		assertThat(ErrandSpecification.withTypeSlug(null).toPredicate(root, null, cb)).isSameAs(expected);
		assertThat(ErrandSpecification.withFreeText(null).toPredicate(root, null, cb)).isSameAs(expected);
		assertThat(ErrandSpecification.withFreeText("  ").toPredicate(root, null, cb)).isSameAs(expected);
		verifyNoInteractions(root);
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"errandNumber", "title", "description", "applicantEmail"
	})
	void freeTextSearchesFieldCaseInsensitively(final String field) {
		final Path<String> column = mock();
		final Expression<String> lowered = mock();
		when(root.<String>get(anyString())).thenAnswer(invocation -> field.equals(invocation.getArgument(0)) ? column : null);
		when(cb.lower(any())).thenAnswer(invocation -> invocation.getArgument(0) == column ? lowered : null);

		ErrandSpecification.withFreeText("RTJ-2026").toPredicate(root, null, cb);

		verify(cb).like(lowered, "%rtj-2026%");
	}
}
