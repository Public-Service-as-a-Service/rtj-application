package se.sundsvall.operaton.deployment.service;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.List;
import org.operaton.bpm.engine.RepositoryService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/**
 * Deploys the models in operaton.deploy-at-startup. The engine skips a model that is unchanged since the last start.
 */
@Component
public class StartupDeployment {

	private static final Logger LOG = LoggerFactory.getLogger(StartupDeployment.class);

	private final RepositoryService repositoryService;
	private final List<String> models;

	public StartupDeployment(final RepositoryService repositoryService, @Value("${operaton.deploy-at-startup:}") final List<String> models) {
		this.repositoryService = repositoryService;
		this.models = models;
	}

	@EventListener(ApplicationReadyEvent.class)
	public void deployModels() {
		models.forEach(this::deployModel);
	}

	private void deployModel(final String path) {
		final var model = new ClassPathResource(path);
		try (final var content = model.getInputStream()) {
			repositoryService.createDeployment()
				.name(model.getFilename())
				.enableDuplicateFiltering(true)
				.addInputStream(model.getFilename(), content)
				.deploy();
			LOG.info("Model {} is deployed", path);
		} catch (final IOException e) {
			throw new UncheckedIOException("Could not read the model %s".formatted(path), e);
		}
	}
}
