package se.sundsvall.rtjmanagement.permit.service.mapper;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.permit.api.model.Permit;
import se.sundsvall.rtjmanagement.permit.integration.db.model.PermitEntity;

import static org.assertj.core.api.Assertions.assertThat;

class PermitMapperTest {

	private static final OffsetDateTime TIME = OffsetDateTime.parse("2026-01-01T00:00:00Z");
	private static final LocalDate DATE = LocalDate.of(2026, 1, 1);

	@Test
	void toPermit() {
		final var entity = PermitEntity.create().withId("id-1").withErrandId("errand-1").withPermitType("EXPLOSIV_VARA").withValidFrom(DATE).withValidUntil(DATE.plusYears(3)).withConditions("Villkor").withStatus("ACTIVE").withCreated(TIME).withModified(
			TIME.plusDays(1));

		assertThat(PermitMapper.toPermitList(List.of(entity))).containsExactly(Permit.create().withId("id-1").withPermitType("EXPLOSIV_VARA").withValidFrom(DATE).withValidUntil(DATE.plusYears(3)).withConditions("Villkor").withStatus("ACTIVE").withCreated(
			TIME).withModified(TIME.plusDays(1)));
	}

	@Test
	void toPermitEntityIgnoresServerControlledFields() {
		final var dto = Permit.create().withId("id-1").withPermitType("EXPLOSIV_VARA").withValidFrom(DATE).withValidUntil(DATE.plusYears(3)).withConditions("Villkor").withStatus("ACTIVE").withCreated(TIME).withModified(TIME.plusDays(1));

		assertThat(PermitMapper.toPermitEntity(dto, "errand-1")).isEqualTo(PermitEntity.create().withErrandId("errand-1").withPermitType("EXPLOSIV_VARA").withValidFrom(DATE).withValidUntil(DATE.plusYears(3)).withConditions("Villkor").withStatus("ACTIVE"));
	}

	@Test
	void handlesNull() {
		assertThat(PermitMapper.toPermit(null)).isNull();
		assertThat(PermitMapper.toPermitEntity(null, "errand-1")).isNull();
		assertThat(PermitMapper.toPermitList(null)).isEmpty();
	}
}
