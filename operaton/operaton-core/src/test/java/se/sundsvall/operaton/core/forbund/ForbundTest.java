package se.sundsvall.operaton.core.forbund;

import java.io.IOException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.operaton.bpm.engine.delegate.DelegateExecution;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ForbundTest {

	@Mock
	private DelegateExecution execution;

	@ParameterizedTest
	@ValueSource(strings = {
		"medelpad", "provforbundet"
	})
	void lansstyrelseComesFromTheProcess(final String forbund) throws IOException {
		when(execution.getVariable("lansstyrelse")).thenReturn("Länsstyrelsen i Norra Provlän");

		assertThat(ForbundConfiguration.read(forbund).getLansstyrelse(execution)).isEqualTo("Länsstyrelsen i Norra Provlän");
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = " ")
	void processWithoutLansstyrelseNamesTheOnlyOne(final String value) throws IOException {
		when(execution.getVariable("lansstyrelse")).thenReturn(value);

		assertThat(ForbundConfiguration.read("medelpad").getLansstyrelse(execution)).isEqualTo("Länsstyrelsen i Västernorrlands län");
	}

	@Test
	void processWithoutLansstyrelseNamesNoneWhenThereAreSeveral() throws IOException {
		assertThat(ForbundConfiguration.read("provforbundet").getLansstyrelse(execution)).isEqualTo("länsstyrelsen i det län där fastigheten ligger");
	}
}
