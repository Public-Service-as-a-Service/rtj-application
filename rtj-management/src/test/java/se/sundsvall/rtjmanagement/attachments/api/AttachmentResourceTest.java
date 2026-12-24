package se.sundsvall.rtjmanagement.attachments.api;

import jakarta.servlet.http.HttpServletResponse;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.client.MultipartBodyBuilder;
import org.springframework.web.multipart.MultipartFile;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.attachments.api.model.Attachment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.MediaType.MULTIPART_FORM_DATA;

class AttachmentResourceTest extends AbstractResourceTest {

	private static final String ERRAND_ID = UUID.randomUUID().toString();
	private static final String ID = UUID.randomUUID().toString();
	private static final String PATH = "/2281/EGENSOTNING/errands/" + ERRAND_ID + "/attachments";

	@Test
	void create() {
		when(attachmentService.createAttachment(eq("2281"), eq("EGENSOTNING"), eq(ERRAND_ID), any(MultipartFile.class), eq("UTBILDNINGSINTYG"))).thenReturn(ID);

		webTestClient.post().uri(PATH + "?category=UTBILDNINGSINTYG").contentType(MULTIPART_FORM_DATA).bodyValue(file().build()).exchange()
			.expectStatus().isCreated()
			.expectHeader().location(PATH + "/" + ID);

		final var captor = ArgumentCaptor.forClass(MultipartFile.class);
		verify(attachmentService).createAttachment(eq("2281"), eq("EGENSOTNING"), eq(ERRAND_ID), captor.capture(), eq("UTBILDNINGSINTYG"));
		assertThat(captor.getValue().getOriginalFilename()).isEqualTo("intyg.pdf");
	}

	@Test
	void createWithUnknownCategory() {
		webTestClient.post().uri(PATH + "?category=OKAND").contentType(MULTIPART_FORM_DATA).bodyValue(file().build()).exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(attachmentService);
	}

	@Test
	void readAll() {
		when(attachmentService.readAttachments("2281", "EGENSOTNING", ERRAND_ID)).thenReturn(List.of(Attachment.create().withFileName("intyg.pdf")));

		webTestClient.get().uri(PATH).exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$[0].fileName").isEqualTo("intyg.pdf");
	}

	@Test
	void read() {
		when(attachmentService.readAttachment("2281", "EGENSOTNING", ERRAND_ID, ID)).thenReturn(Attachment.create().withFileName("intyg.pdf"));

		webTestClient.get().uri(PATH + "/" + ID).exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$.fileName").isEqualTo("intyg.pdf");
	}

	@Test
	void streamFile() {
		doAnswer(invocation -> {
			invocation.getArgument(4, HttpServletResponse.class).getOutputStream().print("innehall");
			return null;
		}).when(attachmentService).streamAttachmentFile(eq("2281"), eq("EGENSOTNING"), eq(ERRAND_ID), eq(ID), any());

		webTestClient.get().uri(PATH + "/" + ID + "/file").exchange()
			.expectStatus().isOk()
			.expectBody(String.class).isEqualTo("innehall");
	}

	@Test
	void delete() {
		webTestClient.delete().uri(PATH + "/" + ID).exchange()
			.expectStatus().isNoContent();

		verify(attachmentService).deleteAttachment("2281", "EGENSOTNING", ERRAND_ID, ID);
	}

	private static MultipartBodyBuilder file() {
		final var builder = new MultipartBodyBuilder();
		builder.part("file", "innehall".getBytes()).filename("intyg.pdf");
		return builder;
	}
}
