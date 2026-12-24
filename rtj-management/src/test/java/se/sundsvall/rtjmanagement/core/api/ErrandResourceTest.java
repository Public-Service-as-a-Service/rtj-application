package se.sundsvall.rtjmanagement.core.api;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import se.sundsvall.rtjmanagement.AbstractResourceTest;
import se.sundsvall.rtjmanagement.core.api.model.Errand;
import se.sundsvall.rtjmanagement.core.api.model.FindErrandsResponse;
import se.sundsvall.rtjmanagement.core.api.model.PatchErrand;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.MediaType.APPLICATION_JSON;

class ErrandResourceTest extends AbstractResourceTest {

	private static final String ID = UUID.randomUUID().toString();
	private static final String PATH = "/2281/EGENSOTNING/errands";

	@Test
	void create() {
		final var request = Errand.create().withTypeSlug("EGENSOTNING").withTitle("Ansökan").withApplicantEmail("anna@example.se");
		when(errandService.createErrand("2281", "EGENSOTNING", request)).thenReturn(ID);

		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(request).exchange()
			.expectStatus().isCreated()
			.expectHeader().location(PATH + "/" + ID);
	}

	@Test
	void createWithoutTitle() {
		webTestClient.post().uri(PATH).contentType(APPLICATION_JSON).bodyValue(Errand.create().withTypeSlug("EGENSOTNING")).exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(errandService);
	}

	@Test
	void read() {
		when(errandService.readErrand("2281", "EGENSOTNING", ID)).thenReturn(Errand.create().withErrandNumber("RTJ-2026-3F7A9C2B"));

		webTestClient.get().uri(PATH + "/" + ID).exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$.errandNumber").isEqualTo("RTJ-2026-3F7A9C2B");
	}

	@Test
	void findIsSortedByLatestTouchedByDefault() {
		when(errandService.findErrands(eq("2281"), eq("EGENSOTNING"), any(), any(), any())).thenReturn(FindErrandsResponse.create().withErrands(List.of(Errand.create().withId(ID))));

		webTestClient.get().uri(PATH + "?q=RTJ-2026&page=2&size=5").exchange()
			.expectStatus().isOk()
			.expectBody().jsonPath("$.errands[0].id").isEqualTo(ID);

		verify(errandService).findErrands(eq("2281"), eq("EGENSOTNING"), any(), eq("RTJ-2026"), eq(PageRequest.of(2, 5, Sort.by("touched").descending())));
	}

	@Test
	void update() {
		final var request = PatchErrand.create().withStatus("DECIDED");

		webTestClient.patch().uri(PATH + "/" + ID).contentType(APPLICATION_JSON).bodyValue(request).exchange()
			.expectStatus().isNoContent();

		verify(errandService).updateErrand("2281", "EGENSOTNING", ID, request);
	}

	@Test
	void delete() {
		webTestClient.delete().uri(PATH + "/" + ID).exchange()
			.expectStatus().isNoContent();

		verify(errandService).deleteErrand("2281", "EGENSOTNING", ID);
	}

	@Test
	void deleteWithInvalidId() {
		webTestClient.delete().uri(PATH + "/fel").exchange()
			.expectStatus().isBadRequest();

		verifyNoInteractions(errandService);
	}
}
