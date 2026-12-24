package se.sundsvall.rtjmanagement.types.egensotning.details.integration.lantmateriet;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import se.sundsvall.rtjmanagement.types.egensotning.details.integration.lantmateriet.model.Registerbeteckningsreferens;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static se.sundsvall.rtjmanagement.types.egensotning.EgensotningTestSupport.FASTIGHET;

@ExtendWith(MockitoExtension.class)
class LantmaterietIntegrationTest {

	@Mock
	private RegisterbeteckningClient client;

	@InjectMocks
	private LantmaterietIntegration integration;

	@Test
	void findsCurrentReference() {
		final var match = new Registerbeteckningsreferens("id", "enhet", "SUNDSVALL TESTBYN 1:23");
		when(client.getRegisterbeteckningsreferenser(FASTIGHET, "gällande", 1)).thenReturn(List.of(match));

		assertThat(integration.findReferens(FASTIGHET)).contains(match);
	}

	@Test
	void noMatch() {
		when(client.getRegisterbeteckningsreferenser(FASTIGHET, "gällande", 1)).thenReturn(List.of(), (List<Registerbeteckningsreferens>) null);

		assertThat(integration.findReferens(FASTIGHET)).isEmpty();
		assertThat(integration.findReferens(FASTIGHET)).isEmpty();
	}

	@Test
	void outageGivesNoMatch() {
		when(client.getRegisterbeteckningsreferenser(FASTIGHET, "gällande", 1)).thenThrow(new IllegalStateException("nere"));

		assertThat(integration.findReferens(FASTIGHET)).isEmpty();
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = " ")
	void blankInputIsNotLookedUp(final String beteckning) {
		assertThat(integration.findReferens(beteckning)).isEmpty();
		verifyNoInteractions(client);
	}
}
