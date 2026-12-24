package se.sundsvall.rtjmanagement.decisions.service.event;

import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.core.service.event.ErrandDeleted;
import se.sundsvall.rtjmanagement.decisions.integration.db.DecisionRepository;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;

class DecisionErrandDeletedListenerTest {

	@Test
	void deletesDataForTheErrand() {
		final var repository = mock(DecisionRepository.class);

		new DecisionErrandDeletedListener(repository).on(new ErrandDeleted("errand-1", "EGENSOTNING", "2281", "NS", null, OffsetDateTime.parse("2026-01-01T00:00:00Z")));

		verify(repository).deleteByErrandId("errand-1");
		verifyNoMoreInteractions(repository);
	}
}
