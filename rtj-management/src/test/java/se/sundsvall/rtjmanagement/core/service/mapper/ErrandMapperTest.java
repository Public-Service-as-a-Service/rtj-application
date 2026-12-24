package se.sundsvall.rtjmanagement.core.service.mapper;

import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.core.api.model.Errand;
import se.sundsvall.rtjmanagement.core.integration.db.model.ErrandEntity;

import static org.assertj.core.api.Assertions.assertThat;

class ErrandMapperTest {

	private static final OffsetDateTime TIME = OffsetDateTime.parse("2026-01-01T00:00:00Z");

	@Test
	void toErrand() {
		assertThat(ErrandMapper.toErrand(ErrandEntity.create()
			.withId("id").withMunicipalityId("2281").withNamespace("NS").withErrandNumber("RTJ-1").withTypeSlug("type").withTitle("title").withStatus("status")
			.withDescription("description").withPriority("HIGH").withReporterUserId("reporter").withAssignedUserId("assigned").withApplicantEmail("a@example.se")
			.withProcessDefinitionName("process").withProcessInstanceId("instance").withCreated(TIME).withModified(TIME.plusDays(1)).withTouched(TIME.plusDays(2))))
			.isEqualTo(Errand.create()
				.withId("id").withMunicipalityId("2281").withNamespace("NS").withErrandNumber("RTJ-1").withTypeSlug("type").withTitle("title").withStatus("status")
				.withDescription("description").withPriority("HIGH").withReporterUserId("reporter").withAssignedUserId("assigned").withApplicantEmail("a@example.se")
				.withProcessDefinitionName("process").withProcessInstanceId("instance").withCreated(TIME).withModified(TIME.plusDays(1)).withTouched(TIME.plusDays(2)));
	}

	@Test
	void toErrandEntityIgnoresServerControlledFields() {
		assertThat(ErrandMapper.toErrandEntity(Errand.create()
			.withId("id").withMunicipalityId("fel").withNamespace("fel").withErrandNumber("RTJ-1").withTypeSlug("type").withTitle("title").withStatus("status")
			.withDescription("description").withPriority("HIGH").withReporterUserId("reporter").withAssignedUserId("assigned").withApplicantEmail("a@example.se")
			.withProcessDefinitionName("process").withProcessInstanceId("instance").withCreated(TIME), "NS", "2281"))
			.isEqualTo(ErrandEntity.create()
				.withMunicipalityId("2281").withNamespace("NS").withErrandNumber("RTJ-1").withTypeSlug("type").withTitle("title").withStatus("status")
				.withDescription("description").withPriority("HIGH").withReporterUserId("reporter").withAssignedUserId("assigned").withApplicantEmail("a@example.se")
				.withProcessDefinitionName("process"));
	}

	@Test
	void handlesNull() {
		assertThat(ErrandMapper.toErrand(null)).isNull();
		assertThat(ErrandMapper.toErrandEntity(null, "NS", "2281")).isNull();
		assertThat(ErrandMapper.toErrandList(null)).isEmpty();
		assertThat(ErrandMapper.toFindErrandsResponse(null).getErrands()).isEmpty();
	}

	@Test
	void toErrandList() {
		assertThat(ErrandMapper.toErrandList(List.of(ErrandEntity.create().withId("a"), ErrandEntity.create().withId("b")))).extracting(Errand::getId).containsExactly("a", "b");
	}
}
