package se.sundsvall.rtjmanagement.meddelanden.api.model;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

@Schema(description = "E-post i ren text. Avsändaren är alltid förbundet.")
public record EmailRequest(
	@Schema(description = "Mottagarens e-postadress. Utanför produktion går e-posten i stället till miljöns egen adress.", examples = "anna@example.com") @NotBlank @Email String emailAddress,
	@Schema(description = "Ämne", examples = "Beslut i ditt ärende") @NotBlank String subject,
	@Schema(description = "Text", examples = "Ett beslut finns att läsa på Mina sidor.") @NotBlank String message) {}
