package se.sundsvall.rtjmanagement.statushistory.service;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import se.sundsvall.dept44.problem.ThrowableProblem;
import se.sundsvall.rtjmanagement.core.integration.db.ErrandRepository;
import se.sundsvall.rtjmanagement.core.integration.db.model.ErrandEntity;
import se.sundsvall.rtjmanagement.statushistory.api.model.StatusHistoryEntry;
import se.sundsvall.rtjmanagement.statushistory.integration.db.StatusHistoryRepository;
import se.sundsvall.rtjmanagement.statushistory.integration.db.model.StatusHistoryEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@ExtendWith(MockitoExtension.class)
class StatusHistoryServiceTest {

	@Mock
	private ErrandRepository errandRepository;

	@Mock
	private StatusHistoryRepository repository;

	@InjectMocks
	private StatusHistoryService service;

	@Test
	void listForErrand() {
		final var timestamp = OffsetDateTime.parse("2026-01-01T00:00:00Z");
		when(errandRepository.findByIdAndNamespaceAndMunicipalityId("errand-1", "NS", "2281")).thenReturn(Optional.of(ErrandEntity.create()));
		when(repository.findByErrandIdOrderByChangedAtDesc("errand-1")).thenReturn(List.of(StatusHistoryEntity.create()
			.withErrandId("errand-1").withFromStatus("REGISTERED").withToStatus("DECIDED").withChangedBy("jane01doe").withChangedAt(timestamp)));

		assertThat(service.listForErrand("2281", "NS", "errand-1")).containsExactly(new StatusHistoryEntry(null, "errand-1", "REGISTERED", "DECIDED", "jane01doe", timestamp));
	}

	@Test
	void errandInAnotherNamespaceIsNotFound() {
		assertThatThrownBy(() -> service.listForErrand("2281", "NS", "errand-1"))
			.isInstanceOfSatisfying(ThrowableProblem.class, problem -> assertThat(problem.getStatus()).isEqualTo(NOT_FOUND))
			.hasMessageContaining("No errand with id 'errand-1' found in namespace 'NS'");
		verifyNoInteractions(repository);
	}
}
