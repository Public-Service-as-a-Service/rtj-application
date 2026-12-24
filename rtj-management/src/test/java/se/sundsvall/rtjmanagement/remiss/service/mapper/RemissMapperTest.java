package se.sundsvall.rtjmanagement.remiss.service.mapper;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.remiss.api.model.Remiss;
import se.sundsvall.rtjmanagement.remiss.integration.db.model.RemissEntity;

import static org.assertj.core.api.Assertions.assertThat;

class RemissMapperTest {

	private static final OffsetDateTime TIME = OffsetDateTime.parse("2026-01-01T00:00:00Z");
	private static final LocalDate DATE = LocalDate.of(2026, 1, 1);

	@Test
	void toRemiss() {
		final var entity = RemissEntity.create().withId("id-1").withErrandId("errand-1").withInstans("POLIS").withRecipient("Polisen").withSentAt(DATE).withDueAt(DATE.plusDays(30)).withResponseText("Ja").withStatus("SENT").withCreated(TIME).withModified(
			TIME.plusDays(1));

		assertThat(RemissMapper.toRemissList(List.of(entity))).containsExactly(Remiss.create().withId("id-1").withInstans("POLIS").withRecipient("Polisen").withSentAt(DATE).withDueAt(DATE.plusDays(30)).withResponseText("Ja").withStatus("SENT").withCreated(
			TIME).withModified(TIME.plusDays(1)));
	}

	@Test
	void toRemissEntityIgnoresServerControlledFields() {
		final var dto = Remiss.create().withId("id-1").withInstans("POLIS").withRecipient("Polisen").withSentAt(DATE).withDueAt(DATE.plusDays(30)).withResponseText("Ja").withStatus("SENT").withCreated(TIME).withModified(TIME.plusDays(1));

		assertThat(RemissMapper.toRemissEntity(dto, "errand-1")).isEqualTo(RemissEntity.create().withErrandId("errand-1").withInstans("POLIS").withRecipient("Polisen").withSentAt(DATE).withDueAt(DATE.plusDays(30)).withResponseText("Ja").withStatus(
			"SENT"));
	}

	@Test
	void handlesNull() {
		assertThat(RemissMapper.toRemiss(null)).isNull();
		assertThat(RemissMapper.toRemissEntity(null, "errand-1")).isNull();
		assertThat(RemissMapper.toRemissList(null)).isEmpty();
	}
}
