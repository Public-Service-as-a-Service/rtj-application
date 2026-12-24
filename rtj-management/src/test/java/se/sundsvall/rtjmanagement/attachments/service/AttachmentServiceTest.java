package se.sundsvall.rtjmanagement.attachments.service;

import java.sql.Blob;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import javax.sql.rowset.serial.SerialBlob;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import se.sundsvall.dept44.problem.ThrowableProblem;
import se.sundsvall.rtjmanagement.attachments.api.model.Attachment;
import se.sundsvall.rtjmanagement.attachments.integration.db.AttachmentRepository;
import se.sundsvall.rtjmanagement.attachments.integration.db.model.AttachmentDataEntity;
import se.sundsvall.rtjmanagement.attachments.integration.db.model.AttachmentEntity;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.core.integration.db.model.ErrandEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.INTERNAL_SERVER_ERROR;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@ExtendWith(MockitoExtension.class)
class AttachmentServiceTest {

	private static final String ERRAND_ID = "errand-1";

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private AttachmentRepository repository;

	@InjectMocks
	private AttachmentService service;

	@Test
	void createFromUpload() {
		errandExists();
		saves();

		assertThat(service.createAttachment("2281", "NS", ERRAND_ID, new MockMultipartFile("file", "intyg.pdf", "application/pdf", "innehall".getBytes()), "UTBILDNINGSINTYG")).isEqualTo("id-1");

		assertSaved("intyg.pdf", "UTBILDNINGSINTYG");
	}

	@Test
	void createFromBytes() {
		errandExists();
		saves();

		assertThat(service.createAttachment("2281", "NS", ERRAND_ID, "innehall".getBytes(), "beslut.pdf", "application/pdf", "DECISION")).isEqualTo("id-1");

		assertSaved("beslut.pdf", "DECISION");
	}

	@Test
	void readAll() {
		errandExists();
		when(repository.findByErrandId(ERRAND_ID)).thenReturn(List.of(AttachmentEntity.create().withFileName("a.pdf")));

		assertThat(service.readAttachments("2281", "NS", ERRAND_ID)).containsExactly(Attachment.create().withFileName("a.pdf"));
	}

	@Test
	void errandMissing() {
		assertNotFound(() -> service.readAttachments("2281", "NS", ERRAND_ID), "No errand with id 'errand-1'");
		assertNotFound(() -> service.createAttachment("2281", "NS", ERRAND_ID, new byte[0], "a", "b", "c"), "No errand with id 'errand-1'");
		verifyNoInteractions(repository);
	}

	@Test
	void hasAttachmentOfCategory() {
		when(repository.existsByErrandIdAndCategory(ERRAND_ID, "DECISION")).thenReturn(true);

		assertThat(service.hasAttachmentOfCategory(ERRAND_ID, "DECISION")).isTrue();
		assertThat(service.hasAttachmentOfCategory(ERRAND_ID, "OTHER")).isFalse();
	}

	@Test
	void readAndDelete() {
		final var entity = AttachmentEntity.create().withFileName("a.pdf");
		attachmentExists(entity);

		assertThat(service.readAttachment("2281", "NS", ERRAND_ID, "id-1")).isEqualTo(Attachment.create().withFileName("a.pdf"));
		service.deleteAttachment("2281", "NS", ERRAND_ID, "id-1");

		verify(repository).delete(entity);
	}

	@Test
	void attachmentMissing() {
		assertNotFound(() -> service.readAttachment("2281", "NS", ERRAND_ID, "saknas"), "No attachment with id 'saknas'");
		assertNotFound(() -> service.deleteAttachment("2281", "NS", ERRAND_ID, "saknas"), "No attachment with id 'saknas'");
	}

	@Test
	void stream() throws Exception {
		attachmentExists(AttachmentEntity.create().withFileName("a.pdf").withMimeType("application/pdf").withFileSize(8)
			.withAttachmentData(AttachmentDataEntity.create().withFile(new SerialBlob("innehall".getBytes()))));
		final var response = new MockHttpServletResponse();

		service.streamAttachmentFile("2281", "NS", ERRAND_ID, "id-1", response);

		assertThat(response.getContentAsString()).isEqualTo("innehall");
		assertThat(response.getContentType()).isEqualTo("application/pdf");
		assertThat(response.getContentLength()).isEqualTo(8);
		assertThat(response.getHeader("Content-Disposition")).isEqualTo("attachment; filename=\"a.pdf\"");
	}

	@ParameterizedTest
	@CsvSource(quoteCharacter = '|', value = {
		"a\"b.pdf, attachment; filename=\"a\\\"b.pdf\"",
		"skiss å.pdf, attachment; filename=\"skiss a.pdf\"; filename*=UTF-8''skiss%20%C3%A5.pdf"
	})
	void streamEscapesFileName(final String fileName, final String expected) throws Exception {
		attachmentExists(AttachmentEntity.create().withFileName(fileName).withMimeType("application/pdf")
			.withAttachmentData(AttachmentDataEntity.create().withFile(new SerialBlob("innehall".getBytes()))));
		final var response = new MockHttpServletResponse();

		service.streamAttachmentFile("2281", "NS", ERRAND_ID, "id-1", response);

		assertThat(response.getHeader("Content-Disposition")).isEqualTo(expected);
	}

	@Test
	void streamFails() throws Exception {
		final var blob = mock(Blob.class);
		when(blob.getBinaryStream()).thenThrow(new SQLException("trasig"));
		attachmentExists(AttachmentEntity.create().withId("id-1").withMimeType("application/pdf").withAttachmentData(AttachmentDataEntity.create().withFile(blob)));

		assertThatThrownBy(() -> service.streamAttachmentFile("2281", "NS", ERRAND_ID, "id-1", new MockHttpServletResponse()))
			.isInstanceOfSatisfying(ThrowableProblem.class, problem -> assertThat(problem.getStatus()).isEqualTo(INTERNAL_SERVER_ERROR))
			.hasMessageContaining("SQLException occurred when copying file with attachment id 'id-1'");
	}

	private void assertSaved(final String fileName, final String category) {
		final var captor = ArgumentCaptor.forClass(AttachmentEntity.class);
		verify(repository).save(captor.capture());
		final var saved = captor.getValue();
		assertThat(saved.getErrandId()).isEqualTo(ERRAND_ID);
		assertThat(saved.getMunicipalityId()).isEqualTo("2281");
		assertThat(saved.getNamespace()).isEqualTo("NS");
		assertThat(saved.getFileName()).isEqualTo(fileName);
		assertThat(saved.getMimeType()).isEqualTo("application/pdf");
		assertThat(saved.getFileSize()).isEqualTo(8);
		assertThat(saved.getCategory()).isEqualTo(category);
	}

	private static void assertNotFound(final ThrowingCallable call, final String message) {
		assertThatThrownBy(call).isInstanceOfSatisfying(ThrowableProblem.class, problem -> assertThat(problem.getStatus()).isEqualTo(NOT_FOUND)).hasMessageContaining(message);
	}

	private void errandExists() {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, "NS", "2281")).thenReturn(Optional.of(ErrandEntity.create()));
	}

	private void saves() {
		when(repository.save(any())).thenAnswer(invocation -> invocation.<AttachmentEntity>getArgument(0).withId("id-1"));
	}

	private void attachmentExists(final AttachmentEntity entity) {
		when(repository.findByNamespaceAndMunicipalityIdAndErrandIdAndId("NS", "2281", ERRAND_ID, "id-1")).thenReturn(Optional.of(entity));
	}
}
