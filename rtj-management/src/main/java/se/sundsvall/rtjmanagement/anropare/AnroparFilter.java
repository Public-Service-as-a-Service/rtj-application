package se.sundsvall.rtjmanagement.anropare;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.security.MessageDigest;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.filter.OncePerRequestFilter;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.springframework.http.HttpHeaders.AUTHORIZATION;
import static org.springframework.http.HttpHeaders.WWW_AUTHENTICATE;
import static org.springframework.http.MediaType.APPLICATION_PROBLEM_JSON_VALUE;

/** Nekar anrop utan en godkänd nyckel i {@code Authorization: Bearer}. */
class AnroparFilter extends OncePerRequestFilter {

	private static final Logger LOG = LoggerFactory.getLogger(AnroparFilter.class);

	private final List<byte[]> accepted;

	AnroparFilter(final List<String> keys) {
		this.accepted = keys.stream().map(key -> ("Bearer " + key).getBytes(UTF_8)).toList();
	}

	@Override
	protected void doFilterInternal(final HttpServletRequest request, final HttpServletResponse response, final FilterChain chain) throws ServletException, IOException {
		if (isAccepted(request.getHeader(AUTHORIZATION))) {
			chain.doFilter(request, response);
			return;
		}
		LOG.warn("Nekade ett anrop utan godkänd nyckel från {}", request.getRemoteAddr());
		response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
		response.setHeader(WWW_AUTHENTICATE, "Bearer");
		response.setContentType(APPLICATION_PROBLEM_JSON_VALUE);
		response.getWriter().write("""
			{"title":"Unauthorized","status":401,"detail":"Service key is missing or wrong"}""");
	}

	private boolean isAccepted(final String authorization) {
		if (authorization == null) {
			return false;
		}
		final var given = authorization.getBytes(UTF_8);
		return accepted.stream().anyMatch(key -> MessageDigest.isEqual(key, given));
	}
}
