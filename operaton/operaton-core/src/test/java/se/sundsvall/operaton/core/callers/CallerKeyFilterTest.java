package se.sundsvall.operaton.core.callers;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.core.Ordered;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.assertj.core.api.Assertions.assertThat;

class CallerKeyFilterTest {

	private final CallerKeyFilter filter = new CallerKeyFilter(List.of("first", "second"));
	private final MockHttpServletRequest request = new MockHttpServletRequest("GET", "/engine-rest/engine");
	private final MockHttpServletResponse response = new MockHttpServletResponse();
	private final MockFilterChain chain = new MockFilterChain();

	@ParameterizedTest
	@ValueSource(strings = {
		"Bearer first", "Bearer second"
	})
	void letsEachCallerIn(final String authorization) throws Exception {
		request.addHeader("Authorization", authorization);

		filter.doFilter(request, response, chain);

		assertThat(chain.getRequest()).isNotNull();
		assertThat(response.getStatus()).isEqualTo(200);
	}

	@ParameterizedTest
	@NullAndEmptySource
	@ValueSource(strings = {
		"Bearer third", "Bearer ", "first", "Basic first"
	})
	void refusesEveryoneElse(final String authorization) throws Exception {
		if (authorization != null) {
			request.addHeader("Authorization", authorization);
		}

		filter.doFilter(request, response, chain);

		assertThat(chain.getRequest()).isNull();
		assertThat(response.getStatus()).isEqualTo(401);
		assertThat(response.getContentType()).startsWith("application/problem+json");
	}

	@Test
	void runsBeforeEveryOtherFilter() {
		final var registration = new CallerConfiguration().callerKeyFilter(new CallerProperties("a".repeat(32), ""));

		assertThat(registration.getOrder()).isEqualTo(Ordered.HIGHEST_PRECEDENCE);
		assertThat(registration.getUrlPatterns()).isEmpty(); // every path
	}
}
