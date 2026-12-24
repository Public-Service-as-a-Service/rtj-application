package se.sundsvall.rtjmanagement.attachments.service.mapper;

import java.io.IOException;
import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.multipart.MultipartFile;
import se.sundsvall.dept44.problem.ThrowableProblem;
import se.sundsvall.rtjmanagement.attachments.api.model.Attachment;
import se.sundsvall.rtjmanagement.attachments.integration.db.model.AttachmentEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.BAD_REQUEST;

class AttachmentMapperTest {

	@Test
	void toAttachment() {
		final var time = OffsetDateTime.parse("2026-01-01T00:00:00Z");

		assertThat(AttachmentMapper.toAttachmentList(List.of(AttachmentEntity.create().withId("id").withFileName("a.pdf").withMimeType("application/pdf").withFileSize(3).withCategory("DECISION").withCreated(time).withModified(time.plusDays(1)))))
			.containsExactly(Attachment.create().withId("id").withFileName("a.pdf").withMimeType("application/pdf").withFileSize(3).withCategory("DECISION").withCreated(time).withModified(time.plusDays(1)));
	}

	@Test
	void contentIsStored() throws Exception {
		final var fromUpload = AttachmentMapper.toAttachmentEntity("errand-1", "NS", "2281", new MockMultipartFile("file", "a.txt", "text/plain", "abc".getBytes()), null);
		final var fromBytes = AttachmentMapper.toAttachmentEntity("errand-1", "NS", "2281", "abc".getBytes(), "a.txt", "text/plain", null);

		assertThat(fromUpload.getAttachmentData().getFile().getBinaryStream()).hasContent("abc");
		assertThat(fromBytes.getAttachmentData().getFile().getBinaryStream()).hasContent("abc");
	}

	@Test
	void unreadableUpload() throws Exception {
		final var file = mock(MultipartFile.class);
		when(file.getInputStream()).thenThrow(new IOException("trasig"));

		assertThatThrownBy(() -> AttachmentMapper.toAttachmentEntity("errand-1", "NS", "2281", file, null))
			.isInstanceOfSatisfying(ThrowableProblem.class, problem -> assertThat(problem.getStatus()).isEqualTo(BAD_REQUEST))
			.hasMessageContaining("Could not read input stream: trasig");
	}

	@Test
	void handlesNull() {
		assertThat(AttachmentMapper.toAttachment(null)).isNull();
		assertThat(AttachmentMapper.toAttachmentList(null)).isEmpty();
		assertThat(AttachmentMapper.toAttachmentEntity("errand-1", "NS", "2281", null, null)).isNull();
		assertThat(AttachmentMapper.toAttachmentEntity("errand-1", "NS", "2281", null, "a", "b", "c")).isNull();
	}
}
