package se.sundsvall.rtjmanagement.statistics.service;

import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.Path;
import jakarta.persistence.criteria.Root;
import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.jpa.domain.Specification;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.core.integration.db.model.ErrandEntity;
import se.sundsvall.rtjmanagement.statistics.api.model.HandlaggareCount;
import se.sundsvall.rtjmanagement.statistics.api.model.StatisticsResponse;
import se.sundsvall.rtjmanagement.statistics.api.model.StatusCount;
import se.sundsvall.rtjmanagement.statushistory.integration.db.StatusHistoryRepository;
import se.sundsvall.rtjmanagement.statushistory.integration.db.model.StatusHistoryEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class StatisticsServiceTest {

	private static final OffsetDateTime START = OffsetDateTime.parse("2026-01-01T00:00:00Z");

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private StatusHistoryRepository historyRepository;

	@InjectMocks
	private StatisticsService service;

	@Captor
	private ArgumentCaptor<Specification<ErrandEntity>> specification;

	@Test
	void countsPerStatusAndAssignee() {
		errands(errand("a", "REGISTERED", "jane"), errand("b", "REGISTERED", " "), errand("c", null, "adam"), errand("d", "DECIDED", "jane"));

		final var result = compute();

		assertThat(result.total()).isEqualTo(4);
		assertThat(result.byStatus()).containsExactly(new StatusCount("DECIDED", 1), new StatusCount("REGISTERED", 2), new StatusCount("UNKNOWN", 1));
		assertThat(result.byHandlaggare()).containsExactly(new HandlaggareCount("adam", 1), new HandlaggareCount("jane", 2));
		assertThat(result.unassigned()).isEqualTo(1);
		assertThat(result.decidedCount()).isEqualTo(1);
		assertThat(result.averageHandlaggningstidSeconds()).isNull();
	}

	@Test
	void timeWithApplicantIsNotCounted() {
		errands(errand("a", "DECIDED", "jane"));
		// 10 min handläggning, 60 min hos sökanden, 5 min handläggning. Historiken kommer med senaste först.
		history("a", change("AWAITING_SUPPLEMENTATION", "DECIDED", 75), change("AWAITING_SUPPLEMENTATION", "ONGOING", 70), change("REGISTERED", "AWAITING_SUPPLEMENTATION", 10));

		assertThat(compute().averageHandlaggningstidSeconds()).isEqualTo(15 * 60);
	}

	@Test
	void averageOverSeveralErrands() {
		errands(errand("a", "DECIDED", "jane"), errand("b", "REJECTED", "jane"));
		history("a", change("REGISTERED", "DECIDED", 10));
		history("b", change("REGISTERED", "REJECTED", 30));

		assertThat(compute().averageHandlaggningstidSeconds()).isEqualTo(20 * 60);
	}

	@Test
	void lastTerminalTransitionEndsTheErrand() {
		errands(errand("a", "REVOKED", "jane"));
		history("a", change("DECIDED", "REVOKED", 40), change("REGISTERED", "DECIDED", 10));

		assertThat(compute().averageHandlaggningstidSeconds()).isEqualTo(40 * 60);
	}

	@Test
	void errandsWithoutUsableHistoryAreSkipped() {
		errands(errand("a", "DECIDED", "jane").withCreated(null), errand("b", "DECIDED", "jane"));
		history("b", change("REGISTERED", null, 5));

		assertThat(compute().averageHandlaggningstidSeconds()).isNull();
	}

	@Test
	void filtersOnTypeAndPeriod() {
		final Root<ErrandEntity> root = mock();
		final CriteriaBuilder cb = mock();
		final Path<OffsetDateTime> created = mock();
		when(root.<OffsetDateTime>get(anyString())).thenAnswer(invocation -> "created".equals(invocation.getArgument(0)) ? created : null);
		errands();

		service.compute("2281", "NS", "EGENSOTNING", START, START.plusDays(1));
		specification.getValue().toPredicate(root, null, cb);

		verify(cb).equal(null, "NS");
		verify(cb).equal(null, "2281");
		verify(cb).equal(null, "EGENSOTNING");
		verify(cb).greaterThanOrEqualTo(created, START);
		verify(cb).lessThanOrEqualTo(created, START.plusDays(1));
	}

	@Test
	void filterIsOptional() {
		final Root<ErrandEntity> root = mock();
		final CriteriaBuilder cb = mock();
		errands();

		service.compute("2281", "NS", null, null, null);
		specification.getValue().toPredicate(root, null, cb);

		verify(root).get("namespace");
		verify(root).get("municipalityId");
		verifyNoMoreInteractions(root);
	}

	private StatisticsResponse compute() {
		return service.compute("2281", "NS", null, null, null);
	}

	private void errands(final ErrandEntity... errands) {
		when(errandRepository.findAll(specification.capture())).thenReturn(List.of(errands));
	}

	private void history(final String errandId, final StatusHistoryEntity... changes) {
		when(historyRepository.findByErrandIdOrderByChangedAtDesc(errandId)).thenReturn(List.of(changes));
	}

	private static ErrandEntity errand(final String id, final String status, final String assignee) {
		return ErrandEntity.create().withId(id).withStatus(status).withAssignedUserId(assignee).withCreated(START);
	}

	private static StatusHistoryEntity change(final String from, final String to, final int minutes) {
		return StatusHistoryEntity.create().withFromStatus(from).withToStatus(to).withChangedAt(START.plusMinutes(minutes));
	}
}
