package se.sundsvall.rtjmanagement.notifications.service;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Sort;
import se.sundsvall.dept44.problem.ThrowableProblem;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.core.integration.db.model.ErrandEntity;
import se.sundsvall.rtjmanagement.notifications.api.model.Notification;
import se.sundsvall.rtjmanagement.notifications.integration.db.NotificationRepository;
import se.sundsvall.rtjmanagement.notifications.integration.db.model.NotificationEntity;

import static java.time.temporal.ChronoUnit.SECONDS;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@ExtendWith(MockitoExtension.class)
class NotificationServiceTest {

	private static final String ERRAND_ID = "errand-1";

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private NotificationRepository repository;

	private NotificationService service;

	@BeforeEach
	void setUp() {
		service = new NotificationService(errandRepository, repository, new NotificationProperties(Duration.ofDays(30)));
	}

	@ParameterizedTest
	@CsvSource({
		"anna, false", "jane01doe, true", ", false"
	})
	void createIsAcknowledgedOnlyWhenOwnerCreatedIt(final String createdBy, final boolean acknowledged) {
		errandExists();
		when(repository.save(any())).thenAnswer(invocation -> invocation.<NotificationEntity>getArgument(0).withId("id-1"));

		assertThat(service.create("2281", "NS", ERRAND_ID, Notification.create().withOwnerId("jane01doe").withCreatedBy(createdBy).withType("CREATE"))).isEqualTo("id-1");

		final var captor = ArgumentCaptor.forClass(NotificationEntity.class);
		verify(repository).save(captor.capture());
		assertThat(captor.getValue().isAcknowledged()).isEqualTo(acknowledged);
		assertThat(captor.getValue().getErrandId()).isEqualTo(ERRAND_ID);
		assertThat(captor.getValue().getExpires()).isCloseTo(OffsetDateTime.now().plus(Duration.ofDays(30)), within(5, SECONDS));
	}

	@Test
	void readUpdateAndDelete() {
		final var entity = NotificationEntity.create().withId("id-1").withDescription("Gammal");
		errandExists();
		when(repository.findByIdAndNamespaceAndMunicipalityIdAndErrandId("id-1", "NS", "2281", ERRAND_ID)).thenReturn(Optional.of(entity));

		assertThat(service.read("2281", "NS", ERRAND_ID, "id-1").getDescription()).isEqualTo("Gammal");

		service.update("2281", "NS", ERRAND_ID, "id-1", Notification.create().withDescription("Ny"));
		assertThat(entity.getDescription()).isEqualTo("Ny");
		verify(repository).save(entity);

		service.delete("2281", "NS", ERRAND_ID, "id-1");
		verify(repository).delete(entity);
	}

	@Test
	void readAll() {
		errandExists();
		when(repository.findAllByNamespaceAndMunicipalityIdAndErrandId("NS", "2281", ERRAND_ID, Sort.unsorted())).thenReturn(List.of(NotificationEntity.create().withId("a")));
		when(repository.findAllByNamespaceAndMunicipalityIdAndOwnerId("NS", "2281", "jane01doe", Sort.unsorted())).thenReturn(List.of(NotificationEntity.create().withId("b")));

		assertThat(service.readAllByErrand("2281", "NS", ERRAND_ID, Sort.unsorted())).extracting(Notification::getId).containsExactly("a");
		assertThat(service.readAllByOwner("2281", "NS", "jane01doe", Sort.unsorted())).extracting(Notification::getId).containsExactly("b");
	}

	@Test
	void acknowledgeAll() {
		errandExists();
		when(repository.acknowledgeAllByErrand("NS", "2281", ERRAND_ID)).thenReturn(3);

		assertThat(service.acknowledgeAll("2281", "NS", ERRAND_ID)).isEqualTo(3);
	}

	@Test
	void errandMissing() {
		assertNotFound(() -> service.acknowledgeAll("2281", "NS", ERRAND_ID), "No errand with id 'errand-1'");
		assertNotFound(() -> service.create("2281", "NS", ERRAND_ID, Notification.create()), "No errand with id 'errand-1'");
		verifyNoInteractions(repository);
	}

	@Test
	void notificationMissing() {
		errandExists();

		assertNotFound(() -> service.read("2281", "NS", ERRAND_ID, "saknas"), "No notification with id 'saknas'");
	}

	private static void assertNotFound(final ThrowingCallable call, final String message) {
		assertThatThrownBy(call).isInstanceOfSatisfying(ThrowableProblem.class, problem -> assertThat(problem.getStatus()).isEqualTo(NOT_FOUND)).hasMessageContaining(message);
	}

	private void errandExists() {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, "NS", "2281")).thenReturn(Optional.of(ErrandEntity.create()));
	}
}
