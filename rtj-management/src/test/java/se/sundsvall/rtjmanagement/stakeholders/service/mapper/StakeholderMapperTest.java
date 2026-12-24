package se.sundsvall.rtjmanagement.stakeholders.service.mapper;

import java.util.List;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.stakeholders.api.model.ContactChannel;
import se.sundsvall.rtjmanagement.stakeholders.api.model.Stakeholder;
import se.sundsvall.rtjmanagement.stakeholders.integration.db.model.StakeholderEntity;
import se.sundsvall.rtjmanagement.stakeholders.integration.db.model.TagEmbeddable;

import static org.assertj.core.api.Assertions.assertThat;

class StakeholderMapperTest {

	@Test
	void mapsAllFieldsBothWays() {
		final var dto = dto();
		final var entity = entity();

		assertThat(StakeholderMapper.toStakeholderEntity(dto, "errand-1")).isEqualTo(entity.withErrandId("errand-1"));
		assertThat(StakeholderMapper.toStakeholderEntityList(List.of(dto), "errand-1")).containsExactly(entity);
		assertThat(StakeholderMapper.toStakeholder(entity.withId("id-1"))).isEqualTo(dto.withId("id-1"));
		assertThat(StakeholderMapper.toStakeholderList(List.of(entity))).containsExactly(dto);
	}

	@Test
	void updateChangesGivenValues() {
		assertThat(StakeholderMapper.updateStakeholderEntity(StakeholderEntity.create().withId("id-1"), dto())).isEqualTo(entity().withId("id-1"));
		assertThat(StakeholderMapper.updateStakeholderEntity(entity(), Stakeholder.create())).isEqualTo(entity());
	}

	@Test
	void handlesNull() {
		final var entity = entity();

		assertThat(StakeholderMapper.toStakeholder(null)).isNull();
		assertThat(StakeholderMapper.toStakeholderEntity(null, "errand-1")).isNull();
		assertThat(StakeholderMapper.toStakeholderList(null)).isEmpty();
		assertThat(StakeholderMapper.toStakeholderEntityList(null, "errand-1")).isEmpty();
		assertThat(StakeholderMapper.updateStakeholderEntity(entity, null)).isSameAs(entity);
		assertThat(StakeholderMapper.updateStakeholderEntity(null, Stakeholder.create())).isNull();
		assertThat(ContactChannelMapper.toContactChannel(null)).isNull();
		assertThat(ContactChannelMapper.toTagEmbeddable(null)).isNull();
	}

	private static Stakeholder dto() {
		return Stakeholder.create().withExternalId("x").withExternalIdType("PRIVATE").withRole("APPLICANT").withFirstName("Anna").withLastName("Sundberg").withOrganizationName("Org").withAddress("Storgatan 5").withCareOf("c/o").withZipCode("85230")
			.withCity("Sundsvall").withCountry("SE")
			.withContactChannels(List.of(ContactChannel.create().withKey("EMAIL").withValue("anna@example.se")));
	}

	private static StakeholderEntity entity() {
		return StakeholderEntity.create().withExternalId("x").withExternalIdType("PRIVATE").withRole("APPLICANT").withFirstName("Anna").withLastName("Sundberg").withOrganizationName("Org").withAddress("Storgatan 5").withCareOf("c/o").withZipCode("85230")
			.withCity("Sundsvall").withCountry("SE")
			.withContactChannels(List.of(TagEmbeddable.create().withKey("EMAIL").withValue("anna@example.se")));
	}
}
