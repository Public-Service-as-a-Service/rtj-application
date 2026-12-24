package se.sundsvall.operaton.deployment.service;

import java.io.UncheckedIOException;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.operaton.bpm.engine.RepositoryService;
import org.operaton.bpm.engine.repository.DeploymentBuilder;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class StartupDeploymentTest {

	private static final String AUTO_CONFIGURATION = "META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports";
	private static final String FILE_NAME = "org.springframework.boot.autoconfigure.AutoConfiguration.imports";

	@Mock
	private RepositoryService repositoryServiceMock;

	@Mock
	private DeploymentBuilder deploymentBuilderMock;

	@Test
	void deploysWithDuplicateFiltering() {
		when(repositoryServiceMock.createDeployment()).thenReturn(deploymentBuilderMock);
		when(deploymentBuilderMock.name(FILE_NAME)).thenReturn(deploymentBuilderMock);
		when(deploymentBuilderMock.enableDuplicateFiltering(true)).thenReturn(deploymentBuilderMock);
		when(deploymentBuilderMock.addInputStream(eq(FILE_NAME), any())).thenReturn(deploymentBuilderMock);

		new StartupDeployment(repositoryServiceMock, List.of(AUTO_CONFIGURATION)).deployModels();

		verify(deploymentBuilderMock).enableDuplicateFiltering(true);
		verify(deploymentBuilderMock).deploy();
	}

	@Test
	void deploysNothingWithoutModels() {
		new StartupDeployment(repositoryServiceMock, List.of()).deployModels();

		verifyNoInteractions(repositoryServiceMock);
	}

	@Test
	void failsWhenTheModelIsMissing() {
		final var startupDeployment = new StartupDeployment(repositoryServiceMock, List.of("bpmn/missing.bpmn"));

		assertThatThrownBy(startupDeployment::deployModels)
			.isInstanceOf(UncheckedIOException.class)
			.hasMessageContaining("bpmn/missing.bpmn");
		verify(deploymentBuilderMock, never()).deploy();
	}
}
