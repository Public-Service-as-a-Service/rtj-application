package se.sundsvall.rtjmanagement.statushistory.service.event;

import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import se.sundsvall.rtjmanagement.core.service.event.ErrandStatusChanged;
import se.sundsvall.rtjmanagement.statushistory.integration.db.StatusHistoryRepository;
import se.sundsvall.rtjmanagement.statushistory.integration.db.model.StatusHistoryEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class StatusHistoryListenerTest {

	@Test
	void savesTransition() {
		final var repository = mock(StatusHistoryRepository.class);
		final var timestamp = OffsetDateTime.parse("2026-01-01T00:00:00Z");

		new StatusHistoryListener(repository).on(new ErrandStatusChanged("errand-1", "EGENSOTNING", "2281", "NS", "REGISTERED", "DECIDED", "jane01doe", timestamp));

		final var captor = ArgumentCaptor.forClass(StatusHistoryEntity.class);
		verify(repository).save(captor.capture());
		assertThat(captor.getValue())
			.extracting(StatusHistoryEntity::getErrandId, StatusHistoryEntity::getFromStatus, StatusHistoryEntity::getToStatus, StatusHistoryEntity::getChangedBy, StatusHistoryEntity::getChangedAt)
			.containsExactly("errand-1", "REGISTERED", "DECIDED", "jane01doe", timestamp);
	}
}
