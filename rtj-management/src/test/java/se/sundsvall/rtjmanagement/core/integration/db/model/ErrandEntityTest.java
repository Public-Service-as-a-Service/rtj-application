package se.sundsvall.rtjmanagement.core.integration.db.model;

import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

import static java.time.temporal.ChronoUnit.SECONDS;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

class ErrandEntityTest {

	private static final OffsetDateTime CREATED = OffsetDateTime.parse("2026-01-01T00:00:00Z");

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = " ")
	void getsErrandNumberWhenSaved(final String number) {
		final var entity = ErrandEntity.create().withErrandNumber(number);

		entity.onCreateOrUpdate();

		assertThat(entity.getErrandNumber()).matches("RTJ-\\d{4}-[0-9A-F]{8}");
		assertThat(entity.getTouched()).isCloseTo(OffsetDateTime.now(), within(5, SECONDS));
	}

	@Test
	void keepsErrandNumber() {
		final var entity = ErrandEntity.create().withErrandNumber("RTJ-2026-3F7A9C2B");

		entity.onCreateOrUpdate();

		assertThat(entity.getErrandNumber()).isEqualTo("RTJ-2026-3F7A9C2B");
	}

	@Test
	void touchedFallsBackToModifiedAndCreated() {
		assertThat(ErrandEntity.create().withCreated(CREATED).withModified(CREATED.plusDays(1)).withTouched(CREATED.plusDays(2)).getTouched()).isEqualTo(CREATED.plusDays(2));
		assertThat(ErrandEntity.create().withCreated(CREATED).withModified(CREATED.plusDays(1)).getTouched()).isEqualTo(CREATED.plusDays(1));
		assertThat(ErrandEntity.create().withCreated(CREATED).withModified(CREATED.minusDays(1)).getTouched()).isEqualTo(CREATED);
		assertThat(ErrandEntity.create().getTouched()).isNull();
	}
}
