package se.sundsvall.rtjmanagement.core.service.mapper;

import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.core.api.model.PatchErrand;
import se.sundsvall.rtjmanagement.core.integration.db.model.ErrandEntity;

import static org.assertj.core.api.Assertions.assertThat;

class PatchMapperTest {

	@Test
	void changesGivenValues() {
		assertThat(PatchMapper.patchErrand(ErrandEntity.create().withId("id"), PatchErrand.create()
			.withTitle("title").withStatus("status").withDescription("description").withPriority("HIGH").withReporterUserId("reporter").withAssignedUserId("assigned").withApplicantEmail("anna@example.org")))
			.isEqualTo(ErrandEntity.create().withId("id")
				.withTitle("title").withStatus("status").withDescription("description").withPriority("HIGH").withReporterUserId("reporter").withAssignedUserId("assigned").withApplicantEmail("anna@example.org"));
	}

	@Test
	void keepsValuesThatAreNotGiven() {
		final var entity = ErrandEntity.create().withTitle("title").withStatus("status");

		assertThat(PatchMapper.patchErrand(entity, PatchErrand.create())).isEqualTo(ErrandEntity.create().withTitle("title").withStatus("status"));
		assertThat(PatchMapper.patchErrand(entity, null)).isSameAs(entity);
		assertThat(PatchMapper.patchErrand(null, PatchErrand.create())).isNull();
	}
}
