package se.sundsvall.rtjmanagement.shared;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThat;
import static se.sundsvall.rtjmanagement.shared.DecisionTexts.joinWithin;

class DecisionTextsTest {

	@ParameterizedTest
	@CsvSource(delimiter = '|', value = {
		"16 | aaaa; bbbb; cccc",
		"15 | 3 enligt ansökan",
		"100 | aaaa; bbbb; cccc"
	})
	void joinsAllItemsThatFit(final int maxLength, final String expected) {
		assertThat(joinWithin(List.of("aaaa", "bbbb", "cccc"), maxLength)).isEqualTo(expected);
	}

	@Test
	void statesHowManyItemsAreLeftOut() {
		final var items = List.of("a".repeat(20), "b".repeat(20), "c".repeat(20), "d".repeat(20));

		assertThat(joinWithin(items, 80)).isEqualTo("a".repeat(20) + "; " + "b".repeat(20) + " samt ytterligare 2 enligt ansökan").hasSizeLessThanOrEqualTo(80);
	}
}
