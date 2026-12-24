package se.sundsvall.rtjmanagement.types.egensotning.details.integration.eneo;

import com.sun.net.httpserver.HttpServer;
import generated.eneo.AskAssistant;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.http.converter.autoconfigure.HttpMessageConvertersAutoConfiguration;
import org.springframework.boot.jackson.autoconfigure.JacksonAutoConfiguration;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.cloud.openfeign.FeignAutoConfiguration;
import se.sundsvall.dept44.exception.ServerProblem;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Skapar den riktiga klienten (utan resten av applikationen) och anropar en lokal låtsasserver. */
class EneoConfigurationTest {

	private static final UUID ASSISTANT_ID = new UUID(0, 1);

	private final Map<String, String> received = new ConcurrentHashMap<>();
	private HttpServer server;
	private int status = 200;

	@BeforeEach
	void setUp() throws Exception {
		server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
		server.createContext("/", exchange -> {
			final var path = exchange.getRequestURI().getPath();
			final var isToken = path.equals("/token");
			if (!isToken) {
				received.put("path", exchange.getRequestMethod() + " " + path);
				received.put("api-key", String.valueOf(exchange.getRequestHeaders().getFirst("api-key")));
				received.put("authorization", String.valueOf(exchange.getRequestHeaders().getFirst("Authorization")));
				received.put("body", new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
			}
			final var body = (isToken ? "{\"access_token\": \"test-token\", \"token_type\": \"Bearer\", \"expires_in\": 3600}" : "{\"answer\": \"Svar\"}").getBytes(StandardCharsets.UTF_8);
			exchange.getResponseHeaders().add("Content-Type", "application/json");
			exchange.sendResponseHeaders(isToken ? 200 : status, body.length);
			exchange.getResponseBody().write(body);
			exchange.close();
		});
		server.start();
	}

	@AfterEach
	void tearDown() {
		server.stop(0);
	}

	@Test
	void clientSendsApiKeyAndToken() {
		contextRunner().run(context -> {
			final var answer = context.getBean(EneoClient.class).askAssistant(ASSISTANT_ID, new AskAssistant().question("Fråga"));

			assertThat(answer.getAnswer()).isEqualTo("Svar");
			assertThat(received)
				.containsEntry("path", "POST /api/assistants/" + ASSISTANT_ID + "/sessions/")
				.containsEntry("api-key", "test-nyckel")
				.containsEntry("authorization", "Bearer test-token");
			assertThat(received.get("body")).contains("\"question\":\"Fråga\"");
		});
	}

	@Test
	void errorsBecomeProblems() {
		status = 500;

		contextRunner().run(context -> {
			final var client = context.getBean(EneoClient.class);
			final var request = new AskAssistant().question("Fråga");

			assertThatThrownBy(() -> client.askAssistant(ASSISTANT_ID, request)).isInstanceOf(ServerProblem.class).hasMessageContaining("eneo");
		});
	}

	@Test
	void defaultValues() {
		contextRunner().run(context -> {
			final var properties = context.getBean(EneoProperties.class);

			assertThat(properties.connectTimeoutInSeconds()).isEqualTo(5);
			assertThat(properties.readTimeoutInSeconds()).isEqualTo(30);
			assertThat(properties.oauth2().authorizationGrantType()).isEqualTo("client_credentials");
			assertThat(properties.assistants()).isEqualTo(new EneoProperties.Assistants(ASSISTANT_ID, new UUID(0, 2)));
		});
	}

	@Test
	void missingApiKeyStopsStartup() {
		contextRunner().withPropertyValues("integration.eneo.api-key=").run(context -> assertThat(context).getFailure().rootCause().hasMessageContaining("apiKey"));
	}

	private ApplicationContextRunner contextRunner() {
		final var url = "http://" + server.getAddress().getAddress().getHostAddress() + ":" + server.getAddress().getPort();
		return new ApplicationContextRunner()
			.withConfiguration(AutoConfigurations.of(JacksonAutoConfiguration.class, HttpMessageConvertersAutoConfiguration.class, FeignAutoConfiguration.class))
			.withUserConfiguration(EneoConfiguration.class)
			.withPropertyValues(
				"integration.eneo.url=" + url + "/api",
				"integration.eneo.api-key=test-nyckel",
				"integration.eneo.oauth2.token-url=" + url + "/token",
				"integration.eneo.oauth2.client-id=klient",
				"integration.eneo.oauth2.client-secret=hemlighet",
				"integration.eneo.assistants.brandskyddskontroll=" + ASSISTANT_ID,
				"integration.eneo.assistants.egensotning=" + new UUID(0, 2));
	}
}
