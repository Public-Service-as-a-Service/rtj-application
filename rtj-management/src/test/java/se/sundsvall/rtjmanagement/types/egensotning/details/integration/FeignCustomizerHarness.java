package se.sundsvall.rtjmanagement.types.egensotning.details.integration;

import com.sun.net.httpserver.HttpServer;
import feign.Feign;
import feign.Request;
import feign.RequestLine;
import feign.Response;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import org.springframework.cloud.openfeign.FeignBuilderCustomizer;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.core.AuthorizationGrantType;

/**
 * Bygger en riktig Feign-klient med en integrations inställningar och låter den hämta token från en
 * lokal låtsasserver, så att testerna ser vad som faktiskt skickas.
 */
public final class FeignCustomizerHarness implements AutoCloseable {

	public interface TestApi {
		@RequestLine("GET /test")
		String call();
	}

	private final HttpServer tokenServer;
	private String tokenRequestBody;
	private Request request;
	private Request.Options options;

	public FeignCustomizerHarness() throws IOException {
		tokenServer = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
		tokenServer.createContext("/token", exchange -> {
			tokenRequestBody = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
			final var body = """
				{"access_token": "test-token", "token_type": "Bearer", "expires_in": 3600}""".getBytes(StandardCharsets.UTF_8);
			exchange.getResponseHeaders().add("Content-Type", "application/json");
			exchange.sendResponseHeaders(200, body.length);
			exchange.getResponseBody().write(body);
			exchange.close();
		});
		tokenServer.start();
	}

	public String tokenUrl() {
		return "http://" + tokenServer.getAddress().getAddress().getHostAddress() + ":" + tokenServer.getAddress().getPort() + "/token";
	}

	public ClientRegistration registration(final String id) {
		return ClientRegistration.withRegistrationId(id)
			.tokenUri(tokenUrl())
			.clientId("klient")
			.clientSecret("hemlighet")
			.authorizationGrantType(AuthorizationGrantType.CLIENT_CREDENTIALS)
			.build();
	}

	public String call(final FeignBuilderCustomizer customizer, final int status) {
		final var builder = Feign.builder().client((sentRequest, sentOptions) -> {
			request = sentRequest;
			options = sentOptions;
			return Response.builder().request(sentRequest).status(status).headers(Map.of()).body("svar", StandardCharsets.UTF_8).build();
		});
		customizer.customize(builder);
		return builder.target(TestApi.class, "http://api.test").call();
	}

	public String tokenRequestBody() {
		return tokenRequestBody;
	}

	public Request request() {
		return request;
	}

	public Request.Options options() {
		return options;
	}

	@Override
	public void close() {
		tokenServer.stop(0);
	}
}
