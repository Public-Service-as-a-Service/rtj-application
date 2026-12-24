package se.sundsvall.rtjmanagement.metadata.service.mapper;

import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.metadata.api.model.Lookup;
import se.sundsvall.rtjmanagement.metadata.integration.db.model.LookupEntity;
import se.sundsvall.rtjmanagement.metadata.integration.db.model.LookupKind;

import static org.assertj.core.api.Assertions.assertThat;

class LookupMapperTest {

	@Test
	void toLookup() {
		final var time = OffsetDateTime.parse("2026-01-01T00:00:00Z");

		assertThat(LookupMapper.toLookup(LookupEntity.create().withName("NY").withDisplayName("Ny").withCreated(time).withModified(time.plusDays(1))))
			.isEqualTo(Lookup.create().withName("NY").withDisplayName("Ny").withCreated(time).withModified(time.plusDays(1)));
	}

	@Test
	void handlesNull() {
		final var entity = LookupEntity.create().withDisplayName("Ny");

		assertThat(LookupMapper.toLookup(null)).isNull();
		assertThat(LookupMapper.toLookupEntity(null, LookupKind.STATUS, "NS", "2281")).isNull();
		assertThat(LookupMapper.toLookupList(null)).isEmpty();
		assertThat(LookupMapper.updateLookupEntity(null, Lookup.create())).isNull();
		assertThat(LookupMapper.updateLookupEntity(entity, null).getDisplayName()).isEqualTo("Ny");
		assertThat(LookupMapper.updateLookupEntity(entity, Lookup.create()).getDisplayName()).isEqualTo("Ny");
	}
}
