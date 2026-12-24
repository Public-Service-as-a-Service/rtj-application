package se.sundsvall.rtjmanagement.statistics.api;

import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.statistics.api.model.HandlaggareCount;
import se.sundsvall.rtjmanagement.statistics.api.model.StatisticsResponse;
import se.sundsvall.rtjmanagement.statistics.api.model.StatusCount;

import static org.mockito.Mockito.when;

class StatisticsResourceTest extends AbstractResourceTest {

	private static final StatisticsResponse RESPONSE = new StatisticsResponse(3, List.of(new StatusCount("DECIDED", 3)), List.of(new HandlaggareCount("jane01doe", 2)), 1, 3, 60L);

	@Test
	void withFilters() {
		final var from = OffsetDateTime.parse("2026-01-01T00:00:00Z");
		final var to = OffsetDateTime.parse("2026-12-31T00:00:00Z");
		when(statisticsService.compute("2281", "EGENSOTNING", "EGENSOTNING", from, to)).thenReturn(RESPONSE);

		webTestClient.get().uri("/2281/EGENSOTNING/statistics?typeSlug=EGENSOTNING&from=2026-01-01T00:00:00Z&to=2026-12-31T00:00:00Z").exchange()
			.expectStatus().isOk()
			.expectBody()
			.jsonPath("$.total").isEqualTo(3)
			.jsonPath("$.byStatus[0].count").isEqualTo(3)
			.jsonPath("$.byHandlaggare[0].handlaggare").isEqualTo("jane01doe")
			.jsonPath("$.averageHandlaggningstidSeconds").isEqualTo(60);
	}

	@Test
	void withoutFilters() {
		when(statisticsService.compute("2281", "EGENSOTNING", null, null, null)).thenReturn(RESPONSE);

		webTestClient.get().uri("/2281/EGENSOTNING/statistics").exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$.unassigned").isEqualTo(1);
	}
}
