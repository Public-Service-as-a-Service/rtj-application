package se.sundsvall.rtjmanagement.metadata.api;

import java.util.List;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.metadata.api.model.Lookup;
import se.sundsvall.rtjmanagement.metadata.integration.db.model.LookupKind;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.MediaType.APPLICATION_JSON;

class MetadataResourceTest extends AbstractResourceTest {

	private static final String PATH = "/2281/EGENSOTNING/metadata";

	@Test
	void create() {
		final var request = Lookup.create().withName("NY").withDisplayName("Ny");
		when(metadataService.create("2281", "EGENSOTNING", LookupKind.STATUS, request)).thenReturn("NY");

		webTestClient.post().uri(PATH + "?kind=STATUS").contentType(APPLICATION_JSON).bodyValue(request).exchange()
			.expectStatus().isCreated()
			.expectHeader().location(PATH + "/NY?kind=STATUS");
	}

	@Test
	void createWithoutName() {
		webTestClient.post().uri(PATH + "?kind=STATUS").contentType(APPLICATION_JSON).bodyValue(Lookup.create().withDisplayName("Ny")).exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(metadataService);
	}

	@Test
	void readAll() {
		when(metadataService.readAll("2281", "EGENSOTNING", LookupKind.ROLE)).thenReturn(List.of(Lookup.create().withName("BSK")));

		webTestClient.get().uri(PATH + "?kind=ROLE").exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$[0].name").isEqualTo("BSK");
	}

	@Test
	void readAllWithUnknownKind() {
		webTestClient.get().uri(PATH + "?kind=OKAND").exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(metadataService);
	}

	@Test
	void read() {
		when(metadataService.read("2281", "EGENSOTNING", LookupKind.STATUS, "NY")).thenReturn(Lookup.create().withDisplayName("Ny"));

		webTestClient.get().uri(PATH + "/NY?kind=STATUS").exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$.displayName").isEqualTo("Ny");
	}

	@Test
	void update() {
		final var request = Lookup.create().withDisplayName("Nytt namn");

		webTestClient.patch().uri(PATH + "/NY?kind=STATUS").contentType(APPLICATION_JSON).bodyValue(request).exchange()
			.expectStatus().isNoContent();

		verify(metadataService).update("2281", "EGENSOTNING", LookupKind.STATUS, "NY", request);
	}

	@Test
	void delete() {
		webTestClient.delete().uri(PATH + "/NY?kind=STATUS").exchange()
			.expectStatus().isNoContent();

		verify(metadataService).delete("2281", "EGENSOTNING", LookupKind.STATUS, "NY");
	}
}
