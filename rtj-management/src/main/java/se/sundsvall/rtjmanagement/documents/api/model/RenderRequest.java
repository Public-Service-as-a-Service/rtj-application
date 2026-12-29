package se.sundsvall.rtjmanagement.documents.api.model;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import java.util.Map;
import java.util.Optional;

@Schema(description = "Mall och uppgifter för ett dokument")
public record RenderRequest(
	@Schema(description = "Mallens namn", examples = "raddningstjansten-tillstand-beslut") @NotBlank String template,
	@Schema(description = "Uppgifterna som fylls i mallen. Tomma och utelämnade uppgifter visas inte.") Map<String, Object> parameters) {

	public RenderRequest {
		parameters = Optional.ofNullable(parameters).orElseGet(Map::of);
	}
}
