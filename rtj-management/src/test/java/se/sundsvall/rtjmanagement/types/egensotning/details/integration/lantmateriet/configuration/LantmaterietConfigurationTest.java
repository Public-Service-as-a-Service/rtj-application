package se.sundsvall.rtjmanagement.types.egensotning.details.integration.lantmateriet.configuration;

import org.junit.jupiter.api.Test;
import se.sundsvall.dept44.exception.ServerProblem;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.FeignCustomizerHarness;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class LantmaterietConfigurationTest {

	@Test
	void requestsUseTokenWithTheRequiredScope() throws Exception {
		try (final var harness = new FeignCustomizerHarness()) {
			final var customizer = new LantmaterietConfiguration().feignBuilderCustomizer(new LantmaterietProperties(harness.tokenUrl(), "klient", "hemlighet"));

			assertThat(harness.call(customizer, 200)).isEqualTo("svar");

			assertThat(harness.request().headers().get("Authorization")).containsExactly("Bearer test-token");
			// dept44 lägger till ett slumpat device-scope, och ordningen mellan scopen varierar.
			assertThat(harness.tokenRequestBody())
				.contains("grant_type=client_credentials")
				.containsPattern("scope=([^&]*\\+)?registerbeteckning_direkt_v5_read(\\+|&|$)");
		}
	}

	@Test
	void errorsBecomeProblems() throws Exception {
		try (final var harness = new FeignCustomizerHarness()) {
			final var customizer = new LantmaterietConfiguration().feignBuilderCustomizer(new LantmaterietProperties(harness.tokenUrl(), "klient", "hemlighet"));

			assertThatThrownBy(() -> harness.call(customizer, 500)).isInstanceOf(ServerProblem.class).hasMessageContaining("lantmateriet");
		}
	}
}
