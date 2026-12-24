package se.sundsvall.rtjmanagement.attachments.service.event;

import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.attachments.integration.db.AttachmentRepository;
import se.sundsvall.rtjmanagement.core.service.event.ErrandDeleted;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;

class AttachmentErrandDeletedListenerTest {

	@Test
	void deletesDataForTheErrand() {
		final var repository = mock(AttachmentRepository.class);

		new AttachmentErrandDeletedListener(repository).on(new ErrandDeleted("errand-1", "EGENSOTNING", "2281", "NS", null, OffsetDateTime.parse("2026-01-01T00:00:00Z")));

		verify(repository).deleteByErrandId("errand-1");
		verifyNoMoreInteractions(repository);
	}
}
