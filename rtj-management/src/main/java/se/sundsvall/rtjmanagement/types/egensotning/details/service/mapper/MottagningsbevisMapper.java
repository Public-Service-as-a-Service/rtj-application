package se.sundsvall.rtjmanagement.types.egensotning.details.service.mapper;

import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import se.sundsvall.rtjmanagement.core.integration.db.model.ErrandEntity;
import se.sundsvall.rtjmanagement.stakeholders.api.model.Stakeholder;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.db.model.EgensotningDetailsEntity;

/**
 * Collects the values for the {@code egensotning-mottagningsbevis} template. The letter itself (brevhuvud,
 * hänvisning till 9 § förvaltningslagen, brödtext) is in the template; this mapper only supplies the values
 * it fills in — i första hand mottagaren (Motpart).
 */
@Component
public class MottagningsbevisMapper {

	private static final DateTimeFormatter DATE_FORMATTER = DateTimeFormatter.ofPattern("yyyy-MM-dd");

	public Map<String, Object> toParameters(final ErrandEntity errand, final EgensotningDetailsEntity details, final Stakeholder applicant) {
		final Map<String, Object> parameters = new LinkedHashMap<>();
		parameters.put("applicantName", applicantName(applicant));
		parameters.put("applicantAddress", Optional.ofNullable(applicant).map(Stakeholder::getAddress).orElse(""));
		parameters.put("applicantCity", Optional.ofNullable(applicant).map(Stakeholder::getCity).orElse(""));
		parameters.put("personnummer", personnummer(details, applicant));
		parameters.put("fastighetsbeteckning", Optional.ofNullable(details).map(EgensotningDetailsEntity::getFastighetsbeteckning).orElse(""));
		parameters.put("propertyAddress", Optional.ofNullable(details).map(EgensotningDetailsEntity::getPropertyAddress).orElse(""));
		parameters.put("errandNumber", Optional.ofNullable(errand).map(ErrandEntity::getErrandNumber).orElse(""));
		parameters.put("handlaggare", Optional.ofNullable(errand).map(ErrandEntity::getAssignedUserId).orElse(""));
		parameters.put("date", LocalDate.now(ZoneId.systemDefault()).format(DATE_FORMATTER));

		return parameters;
	}

	private static String applicantName(final Stakeholder applicant) {
		return Optional.ofNullable(applicant)
			.map(stakeholder -> {
				final var fullName = (nullToEmpty(stakeholder.getFirstName()) + " " + nullToEmpty(stakeholder.getLastName())).trim();
				if (StringUtils.hasText(fullName)) {
					return fullName;
				}
				return nullToEmpty(stakeholder.getOrganizationName());
			})
			.orElse("");
	}

	private static String personnummer(final EgensotningDetailsEntity details, final Stakeholder applicant) {
		return Optional.ofNullable(details).map(EgensotningDetailsEntity::getPersonnummer).filter(StringUtils::hasText)
			.or(() -> Optional.ofNullable(applicant).map(Stakeholder::getExternalId))
			.map(PersonnummerMask::mask)
			.orElse("");
	}

	private static String nullToEmpty(final String value) {
		return Optional.ofNullable(value).orElse("");
	}
}
