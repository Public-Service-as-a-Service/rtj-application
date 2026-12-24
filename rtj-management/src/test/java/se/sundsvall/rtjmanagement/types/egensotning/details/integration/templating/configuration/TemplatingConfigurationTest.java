package se.sundsvall.rtjmanagement.types.egensotning.details.integration.templating.configuration;

import java.io.IOException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.cloud.openfeign.FeignBuilderCustomizer;
import org.springframework.security.oauth2.client.registration.InMemoryClientRegistrationRepository;
import se.sundsvall.dept44.exception.ClientProblem;
import se.sundsvall.dept44.exception.ServerProblem;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.FeignCustomizerHarness;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.http.HttpStatus.NOT_FOUND;

class TemplatingConfigurationTest {

	private FeignCustomizerHarness harness;
	private FeignBuilderCustomizer customizer;

	@BeforeEach
	void setUp() throws IOException {
		harness = new FeignCustomizerHarness();
		customizer = new TemplatingConfiguration().feignBuilderCustomizer(new TemplatingProperties(3, 7), new InMemoryClientRegistrationRepository(harness.registration("templating")));
	}

	@AfterEach
	void tearDown() {
		harness.close();
	}

	@Test
	void requestsUseTokenAndConfiguredTimeouts() {
		assertThat(harness.call(customizer, 200)).isEqualTo("svar");

		assertThat(harness.request().headers().get("Authorization")).containsExactly("Bearer test-token");
		assertThat(harness.options().connectTimeoutMillis()).isEqualTo(3000);
		assertThat(harness.options().readTimeoutMillis()).isEqualTo(7000);
	}

	@Test
	void errorsBecomeProblems() {
		assertThatThrownBy(() -> harness.call(customizer, 500)).isInstanceOf(ServerProblem.class).hasMessageContaining("templating");
		// Saknad mall ska synas som 404 och inte döljas bakom 502.
		assertThatThrownBy(() -> harness.call(customizer, 404)).isInstanceOfSatisfying(ClientProblem.class, problem -> assertThat(problem.getStatus()).isEqualTo(NOT_FOUND));
	}
}
