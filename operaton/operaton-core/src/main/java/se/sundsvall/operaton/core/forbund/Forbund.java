package se.sundsvall.operaton.core.forbund;

import java.util.List;
import org.operaton.bpm.engine.delegate.DelegateExecution;
import org.springframework.util.StringUtils;

/**
 * The rescue service this installation belongs to. The process models read it as the bean {@code forbund}, for example
 * {@code ${forbund.namn()}}.
 *
 * @param namn          the name shown as the sender of an email
 * @param formelltNamn  the legal name, which an appeal is sent to
 * @param avsandare     the address email is sent from
 * @param polisensEpost the police registry that is asked for a statement on explosives
 * @param kommuner      the member municipalities
 */
public record Forbund(String namn, String formelltNamn, String avsandare, String polisensEpost, List<Kommun> kommuner) {

	static final String LANSSTYRELSE_VARIABLE = "lansstyrelse";

	private static final String UNKNOWN_LANSSTYRELSE = "länsstyrelsen i det län där fastigheten ligger";

	/** A rescue service can span several counties, so the county board belongs to the municipality. */
	public record Kommun(String namn, String lansstyrelse) {
	}

	/**
	 * The county board a decision is appealed to. rtj-management sends it when it starts the process. A process started
	 * without it names the only county board there is, or none at all, so that a decision never names the wrong one.
	 */
	public String getLansstyrelse(final DelegateExecution execution) {
		if (execution.getVariable(LANSSTYRELSE_VARIABLE) instanceof final String lansstyrelse && StringUtils.hasText(lansstyrelse)) {
			return lansstyrelse;
		}
		final var all = kommuner.stream().map(Kommun::lansstyrelse).distinct().toList();
		if (all.size() == 1) {
			return all.getFirst();
		}
		return UNKNOWN_LANSSTYRELSE;
	}
}
