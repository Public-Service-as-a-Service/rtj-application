package se.sundsvall.rtjmanagement.shared;

import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.permit.integration.db.model.PermitEntity;

import static java.time.temporal.ChronoUnit.SECONDS;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatNoException;
import static org.assertj.core.api.Assertions.within;

class AuditableListenerTest {

	private final AuditableListener listener = new AuditableListener();

	@Test
	void setsCreatedAndModifiedSeparately() {
		final var created = PermitEntity.create();
		final var updated = PermitEntity.create();

		listener.onCreate(created);
		listener.onUpdate(updated);

		assertThat(created.getCreated()).isCloseTo(OffsetDateTime.now(), within(5, SECONDS));
		assertThat(created.getModified()).isNull();
		assertThat(updated.getModified()).isCloseTo(OffsetDateTime.now(), within(5, SECONDS));
		assertThat(updated.getCreated()).isNull();
	}

	@Test
	void ignoresOtherObjects() {
		assertThatNoException().isThrownBy(() -> {
			listener.onCreate("text");
			listener.onUpdate("text");
		});
	}
}
