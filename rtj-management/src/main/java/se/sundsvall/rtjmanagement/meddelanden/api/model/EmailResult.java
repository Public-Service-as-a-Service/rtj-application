package se.sundsvall.rtjmanagement.meddelanden.api.model;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "E-posten är skickad")
public record EmailResult(
	@Schema(description = "Meddelandets id hos den som skickade det. Saknas om inget id gavs.", examples = "8b9e7f0c-2f0b-4c5e-9d53-0f6b1f0a2c11") String messageId) {}
