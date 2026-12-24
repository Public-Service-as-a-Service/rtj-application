package se.sundsvall.rtjmanagement.namespaceconfig.service.mapper;

import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.namespaceconfig.api.model.NamespaceConfig;
import se.sundsvall.rtjmanagement.namespaceconfig.integration.db.model.NamespaceConfigEntity;

import static org.assertj.core.api.Assertions.assertThat;

class NamespaceConfigMapperTest {

	@Test
	void toNamespaceConfig() {
		final var time = OffsetDateTime.parse("2026-01-01T00:00:00Z");

		assertThat(NamespaceConfigMapper.toNamespaceConfig(NamespaceConfigEntity.create().withId(1L).withDisplayName("Namn").withShortCode("N").withCreated(time).withModified(time.plusDays(1))))
			.isEqualTo(NamespaceConfig.create().withId(1L).withDisplayName("Namn").withShortCode("N").withCreated(time).withModified(time.plusDays(1)));
	}

	@Test
	void handlesNull() {
		final var entity = NamespaceConfigEntity.create().withDisplayName("Namn");

		assertThat(NamespaceConfigMapper.toNamespaceConfig(null)).isNull();
		assertThat(NamespaceConfigMapper.toNamespaceConfigEntity(null, "NS", "2281")).isNull();
		assertThat(NamespaceConfigMapper.updateNamespaceConfigEntity(null, NamespaceConfig.create())).isNull();
		assertThat(NamespaceConfigMapper.updateNamespaceConfigEntity(entity, null).getDisplayName()).isEqualTo("Namn");
	}
}
