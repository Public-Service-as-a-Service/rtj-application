package se.sundsvall.rtjmanagement.notifications.service.mapper;

import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.notifications.api.model.Notification;
import se.sundsvall.rtjmanagement.notifications.integration.db.model.NotificationEntity;
import se.sundsvall.rtjmanagement.notifications.integration.db.model.NotificationSubType;
import se.sundsvall.rtjmanagement.notifications.integration.db.model.NotificationType;

import static org.assertj.core.api.Assertions.assertThat;

class NotificationMapperTest {

	private static final OffsetDateTime TIME = OffsetDateTime.parse("2026-01-01T00:00:00Z");

	@Test
	void toEntity() {
		final var source = Notification.create().withOwnerId("owner").withCreatedBy("creator").withType("UPDATE").withSubType("DECISION").withDescription("text").withContent("content").withAcknowledged(true);

		assertThat(NotificationMapper.toEntity(source, "2281", "NS", "errand-1", TIME)).isEqualTo(NotificationEntity.create()
			.withErrandId("errand-1").withMunicipalityId("2281").withNamespace("NS").withOwnerId("owner").withCreatedBy("creator").withType(NotificationType.UPDATE)
			.withSubType(NotificationSubType.DECISION).withDescription("text").withContent("content").withAcknowledged(true).withExpires(TIME));
		assertThat(NotificationMapper.toEntity(Notification.create(), "2281", "NS", "errand-1", TIME).isAcknowledged()).isFalse();
		assertThat(NotificationMapper.toEntity(null, "2281", "NS", "errand-1", TIME)).isNull();
	}

	@Test
	void toDto() {
		assertThat(NotificationMapper.toDto(NotificationEntity.create()
			.withId("id").withErrandId("errand-1").withOwnerId("owner").withCreatedBy("creator").withType(NotificationType.CREATE).withSubType(NotificationSubType.ERRAND)
			.withDescription("text").withContent("content").withAcknowledged(true).withExpires(TIME).withCreated(TIME.plusDays(1)).withModified(TIME.plusDays(2))))
			.isEqualTo(Notification.create()
				.withId("id").withErrandId("errand-1").withOwnerId("owner").withCreatedBy("creator").withType("CREATE").withSubType("ERRAND")
				.withDescription("text").withContent("content").withAcknowledged(true).withExpires(TIME).withCreated(TIME.plusDays(1)).withModified(TIME.plusDays(2)));
		assertThat(NotificationMapper.toDto(null)).isNull();
	}

	@Test
	void applyPatch() {
		final var entity = NotificationEntity.create().withOwnerId("owner").withType(NotificationType.CREATE);

		NotificationMapper.applyPatch(entity, Notification.create().withOwnerId("annan").withType("DELETE").withSubType("SYSTEM").withDescription("ny").withContent("nytt").withAcknowledged(true));

		final var expected = NotificationEntity.create().withOwnerId("owner").withType(NotificationType.DELETE).withSubType(NotificationSubType.SYSTEM).withDescription("ny").withContent("nytt").withAcknowledged(true);
		assertThat(entity).isEqualTo(expected);

		NotificationMapper.applyPatch(entity, Notification.create());
		NotificationMapper.applyPatch(entity, null);
		NotificationMapper.applyPatch(null, Notification.create());
		assertThat(entity).isEqualTo(expected);
	}
}
