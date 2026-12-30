package se.sundsvall.operaton.app;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webtestclient.autoconfigure.AutoConfigureWebTestClient;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.reactive.server.WebTestClient;
import se.sundsvall.operaton.decision.service.DmnService;
import se.sundsvall.operaton.deployment.service.DeploymentService;
import se.sundsvall.operaton.process.service.ProcessService;
import se.sundsvall.operaton.workers.service.TopicService;

import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

/**
 * Calls the running service without a key. Mirrors the configuration of the other app tests so that it shares their
 * context, see {@link RegisteredTopicsTest}.
 */
@SpringBootTest(classes = Application.class, webEnvironment = RANDOM_PORT)
@AutoConfigureWebTestClient
@ActiveProfiles("junit")
class CallerKeyTest {

	@MockitoBean
	private DeploymentService deploymentServiceMock;

	@MockitoBean
	private ProcessService processServiceMock;

	@MockitoBean
	private TopicService topicServiceMock;

	@MockitoBean
	private DmnService dmnServiceMock;

	@Autowired
	private WebTestClient webTestClient;

	@ParameterizedTest
	@ValueSource(strings = {
		"/2281/process-instances", "/engine-rest/engine", "/operaton/app/cockpit/default/", "/operaton/app/admin/default/setup/", "/actuator/health", "/api-docs"
	})
	void nothingAnswersWithoutAKey(final String path) {
		webTestClient.mutate().defaultHeaders(headers -> headers.remove(HttpHeaders.AUTHORIZATION)).build()
			.get().uri(path).exchange().expectStatus().isUnauthorized();
	}

	@ParameterizedTest
	@ValueSource(strings = {
		"/engine-rest/engine", "/api-docs"
	})
	void theErrandServiceIsLetIn(final String path) {
		webTestClient.get().uri(path).exchange().expectStatus().isOk();
	}
}
