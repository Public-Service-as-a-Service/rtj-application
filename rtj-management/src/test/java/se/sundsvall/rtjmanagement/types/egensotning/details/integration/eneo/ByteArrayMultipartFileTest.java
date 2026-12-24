package se.sundsvall.rtjmanagement.types.egensotning.details.integration.eneo;

import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import static org.assertj.core.api.Assertions.assertThat;

class ByteArrayMultipartFileTest {

	private static final byte[] CONTENT = {
		1, 2, 3
	};

	private final ByteArrayMultipartFile file = new ByteArrayMultipartFile("upload_file", "intyg.pdf", "application/pdf", CONTENT);

	@Test
	void metadataAndContent() {
		assertThat(file.getName()).isEqualTo("upload_file");
		assertThat(file.getOriginalFilename()).isEqualTo("intyg.pdf");
		assertThat(file.getContentType()).isEqualTo("application/pdf");
		assertThat(file.isEmpty()).isFalse();
		assertThat(file.getSize()).isEqualTo(3);
		assertThat(file.getBytes()).isEqualTo(CONTENT);
		assertThat(file.getInputStream()).hasBinaryContent(CONTENT);
	}

	@Test
	void missingContentIsAnEmptyFile() {
		final var empty = new ByteArrayMultipartFile("upload_file", null, null, null);

		assertThat(empty.isEmpty()).isTrue();
		assertThat(empty.getSize()).isZero();
		assertThat(empty.getBytes()).isEmpty();
	}

	@Test
	void transferTo(@TempDir final Path directory) throws Exception {
		file.transferTo(directory.resolve("a.pdf"));
		file.transferTo(directory.resolve("b.pdf").toFile());

		assertThat(directory.resolve("a.pdf")).hasBinaryContent(CONTENT);
		assertThat(directory.resolve("b.pdf")).hasBinaryContent(CONTENT);
	}
}
