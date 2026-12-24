package se.sundsvall.rtjmanagement.namespaceconfig.api;

import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.namespaceconfig.api.model.NamespaceConfig;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.MediaType.APPLICATION_JSON;

class NamespaceConfigResourceTest extends AbstractResourceTest {

	private static final String PATH = "/2281/EGENSOTNING/namespace-config";

	@Test
	void create() {
		final var request = NamespaceConfig.create().withDisplayName("Egen sotning").withShortCode("ES");

		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(request).exchange()
			.expectStatus().isCreated()
			.expectHeader().location(PATH);

		verify(namespaceConfigService).create("2281", "EGENSOTNING", request);
	}

	@Test
	void createWithoutDisplayName() {
		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(NamespaceConfig.create()).exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(namespaceConfigService);
	}

	@Test
	void read() {
		when(namespaceConfigService.read("2281", "EGENSOTNING")).thenReturn(NamespaceConfig.create().withDisplayName("Egen sotning"));

		webTestClient.get().uri(PATH).exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$.displayName").isEqualTo("Egen sotning");
	}

	@Test
	void readWithInvalidMunicipalityId() {
		webTestClient.get().uri("/fel/EGENSOTNING/namespace-config").exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(namespaceConfigService);
	}

	@Test
	void update() {
		final var request = NamespaceConfig.create().withShortCode("ES");

		webTestClient.patch().uri(PATH).contentType(APPLICATION_JSON).bodyValue(request).exchange()
			.expectStatus().isNoContent();

		verify(namespaceConfigService).update("2281", "EGENSOTNING", request);
	}

	@Test
	void delete() {
		webTestClient.delete().uri(PATH).exchange()
			.expectStatus().isNoContent();

		verify(namespaceConfigService).delete("2281", "EGENSOTNING");
	}
}
