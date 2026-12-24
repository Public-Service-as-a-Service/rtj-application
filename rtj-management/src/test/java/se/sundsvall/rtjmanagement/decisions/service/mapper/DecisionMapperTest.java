package se.sundsvall.rtjmanagement.decisions.service.mapper;

import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.decisions.api.model.Decision;
import se.sundsvall.rtjmanagement.decisions.integration.db.model.DecisionEntity;

import static org.assertj.core.api.Assertions.assertThat;

class DecisionMapperTest {

	private static final OffsetDateTime TIME = OffsetDateTime.parse("2026-01-01T00:00:00Z");

	@Test
	void toDecision() {
		final var entity = DecisionEntity.create().withId("id-1").withErrandId("errand-1").withDecisionType("FINAL").withValue("APPROVED").withDescription("Motivering").withCreatedBy("chef01").withCreated(TIME);

		assertThat(DecisionMapper.toDecisionList(List.of(entity))).containsExactly(Decision.create().withId("id-1").withDecisionType("FINAL").withValue("APPROVED").withDescription("Motivering").withCreatedBy("chef01").withCreated(TIME));
	}

	@Test
	void toDecisionEntityIgnoresServerControlledFields() {
		final var dto = Decision.create().withId("id-1").withDecisionType("FINAL").withValue("APPROVED").withDescription("Motivering").withCreatedBy("chef01").withCreated(TIME);

		assertThat(DecisionMapper.toDecisionEntity(dto, "errand-1")).isEqualTo(DecisionEntity.create().withErrandId("errand-1").withDecisionType("FINAL").withValue("APPROVED").withDescription("Motivering").withCreatedBy("chef01"));
	}

	@Test
	void handlesNull() {
		assertThat(DecisionMapper.toDecision(null)).isNull();
		assertThat(DecisionMapper.toDecisionEntity(null, "errand-1")).isNull();
		assertThat(DecisionMapper.toDecisionList(null)).isEmpty();
	}
}
