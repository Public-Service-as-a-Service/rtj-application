package se.sundsvall.rtjmanagement.permit.service;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import se.sundsvall.dept44.problem.ThrowableProblem;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.core.integration.db.model.ErrandEntity;
import se.sundsvall.rtjmanagement.forbund.Forbund;
import se.sundsvall.rtjmanagement.permit.api.model.Permit;
import se.sundsvall.rtjmanagement.permit.integration.db.PermitRepository;
import se.sundsvall.rtjmanagement.permit.integration.db.model.PermitEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static se.sundsvall.rtjmanagement.forbund.TestForbund.PROVFORBUND;

@ExtendWith(MockitoExtension.class)
class PermitServiceTest {

	private static final String ERRAND_ID = "errand-1";

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private PermitRepository repository;

	@Spy
	private final Forbund forbund = PROVFORBUND;

	@InjectMocks
	private PermitService service;

	@Test
	void issueFillsInDefaults() {
		errandExists();
		when(repository.save(any())).thenAnswer(invocation -> invocation.<PermitEntity>getArgument(0).withId("id-1"));

		assertThat(service.issue("2281", "NS", ERRAND_ID, Permit.create().withPermitType("EXPLOSIV_VARA").withValidFrom(LocalDate.of(2026, 1, 15)))).isEqualTo("id-1");

		verify(repository).save(PermitEntity.create().withId("id-1").withErrandId(ERRAND_ID).withPermitType("EXPLOSIV_VARA")
			.withValidFrom(LocalDate.of(2026, 1, 15)).withValidUntil(LocalDate.of(2028, 1, 15)).withStatus("ACTIVE"));
	}

	@Test
	void issueStartsTodayWhenNoDateIsGiven() {
		errandExists();
		when(repository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
		final var before = LocalDate.now();

		service.issue("2281", "NS", ERRAND_ID, Permit.create());

		final var captor = ArgumentCaptor.forClass(PermitEntity.class);
		verify(repository).save(captor.capture());
		assertThat(captor.getValue().getValidFrom()).isBetween(before, LocalDate.now());
		assertThat(captor.getValue().getValidUntil()).isNull();
	}

	@Test
	void issueKeepsGivenValues() {
		errandExists();
		when(repository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
		final var from = LocalDate.of(2026, 1, 1);
		final var until = LocalDate.of(2027, 1, 1);

		service.issue("2281", "NS", ERRAND_ID, Permit.create().withPermitType("BRANDFARLIG_VARA").withValidFrom(from).withValidUntil(until).withStatus("REVOKED"));

		verify(repository).save(PermitEntity.create().withErrandId(ERRAND_ID).withPermitType("BRANDFARLIG_VARA").withValidFrom(from).withValidUntil(until).withStatus("REVOKED"));
	}

	@Test
	void issueRejectsExplosivVaraForMoreThanThreeYears() {
		errandExists();
		final var permit = Permit.create().withPermitType("EXPLOSIV_VARA").withValidFrom(LocalDate.of(2026, 3, 2)).withValidUntil(LocalDate.of(2029, 6, 1));

		assertThatThrownBy(() -> service.issue("2281", "NS", ERRAND_ID, permit))
			.isInstanceOfSatisfying(ThrowableProblem.class, problem -> assertThat(problem.getStatus()).isEqualTo(BAD_REQUEST))
			.hasMessageContaining("at most three years");
		verify(repository, never()).save(any());
	}

	@Test
	void revoke() {
		final var entity = PermitEntity.create().withStatus("ACTIVE");
		errandExists();
		when(repository.findByErrandIdAndId(ERRAND_ID, "id-1")).thenReturn(Optional.of(entity));

		service.revoke("2281", "NS", ERRAND_ID, "id-1");

		assertThat(entity.getStatus()).isEqualTo("REVOKED");
		verify(repository).save(entity);
	}

	@Test
	void revokeAllSkipsAlreadyRevoked() {
		final var active = PermitEntity.create().withId("a").withStatus("ACTIVE");
		final var revoked = PermitEntity.create().withId("b").withStatus("REVOKED");
		errandExists();
		when(repository.findByErrandIdOrderByCreatedDesc(ERRAND_ID)).thenReturn(List.of(active, revoked));

		service.revokeAllForErrand("2281", "NS", ERRAND_ID);

		assertThat(active.getStatus()).isEqualTo("REVOKED");
		verify(repository).save(active);
		verify(repository, never()).save(revoked);
	}

	@Test
	void readAndDelete() {
		final var entity = PermitEntity.create().withId("id-1").withConditions("Villkor");
		errandExists();
		when(repository.findByErrandIdAndId(ERRAND_ID, "id-1")).thenReturn(Optional.of(entity));

		assertThat(service.read("2281", "NS", ERRAND_ID, "id-1")).isEqualTo(Permit.create().withId("id-1").withConditions("Villkor"));
		service.delete("2281", "NS", ERRAND_ID, "id-1");

		verify(repository).delete(entity);
	}

	@Test
	void readAll() {
		errandExists();
		when(repository.findByErrandIdOrderByCreatedDesc(ERRAND_ID)).thenReturn(List.of(PermitEntity.create().withId("id-1").withConditions("Villkor")));

		assertThat(service.readAll("2281", "NS", ERRAND_ID)).containsExactly(Permit.create().withId("id-1").withConditions("Villkor"));
	}

	@Test
	void missing() {
		errandExists();

		assertNotFound(() -> service.read("2281", "NS", ERRAND_ID, "saknas"), "No permit with id 'saknas'");
		assertNotFound(() -> service.delete("2281", "NS", ERRAND_ID, "saknas"), "No permit with id 'saknas'");
		verify(repository, never()).delete(any());
	}

	@Test
	void errandMissing() {
		assertNotFound(() -> service.readAll("2281", "NS", ERRAND_ID), "No errand with id 'errand-1'");
		assertNotFound(() -> service.read("2281", "NS", ERRAND_ID, "id-1"), "No errand with id 'errand-1'");
		verifyNoInteractions(repository);
	}

	private static void assertNotFound(final ThrowingCallable call, final String message) {
		assertThatThrownBy(call).isInstanceOfSatisfying(ThrowableProblem.class, problem -> assertThat(problem.getStatus()).isEqualTo(NOT_FOUND)).hasMessageContaining(message);
	}

	private void errandExists() {
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId(ERRAND_ID, "NS", "2281")).thenReturn(Optional.of(ErrandEntity.create().withId(ERRAND_ID)));
	}
}
