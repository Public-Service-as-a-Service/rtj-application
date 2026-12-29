package se.sundsvall.rtjmanagement.documents.service;

import java.util.Arrays;
import java.util.Optional;

/** The templates that exist. The file is {@code documents/<identifier>.html}. */
public enum DocumentTemplate {

	EGENSOTNING_BESLUT("egensotning-beslut"),
	EGENSOTNING_MOTTAGNINGSBEVIS("egensotning-mottagningsbevis"),
	TILLSTAND_BESLUT("raddningstjansten-tillstand-beslut");

	private final String identifier;

	DocumentTemplate(final String identifier) {
		this.identifier = identifier;
	}

	public String identifier() {
		return identifier;
	}

	public static Optional<DocumentTemplate> of(final String identifier) {
		return Arrays.stream(values()).filter(template -> template.identifier.equals(identifier)).findFirst();
	}
}
