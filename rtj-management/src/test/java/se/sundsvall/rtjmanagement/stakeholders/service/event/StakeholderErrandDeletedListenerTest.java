package se.sundsvall.rtjmanagement.stakeholders.service.event;

import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.core.service.event.ErrandDeleted;
import se.sundsvall.rtjmanagement.stakeholders.integration.db.StakeholderRepository;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;

class StakeholderErrandDeletedListenerTest {

	@Test
	void deletesDataForTheErrand() {
		final var repository = mock(StakeholderRepository.class);

		new StakeholderErrandDeletedListener(repository).on(new ErrandDeleted("errand-1", "EGENSOTNING", "2281", "NS", null, OffsetDateTime.parse("2026-01-01T00:00:00Z")));

		verify(repository).deleteByErrandId("errand-1");
		verifyNoMoreInteractions(repository);
	}
}
