package se.sundsvall.operaton.app;

import java.io.IOException;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.EnumerablePropertySource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;

/** Every rescue service runs the same models, so nothing that belongs to one of them may be written in a model. */
class ProcessModelsTest {

	/** Settings for other services, with ordinary words and numbers such as TILLSYN and 3 that a model may contain. */
	private static final Pattern NOT_IN_PROCESSES = Pattern.compile("(giltighet|sotningsfrister|fakturering)\\..*|.*\\.(allaArenden|kopiaAvBeslut)");

	static Stream<Resource> models() throws IOException {
		return Stream.of(new PathMatchingResourcePatternResolver().getResources("classpath:bpmn/*.bpmn"));
	}

	@ParameterizedTest
	@MethodSource("models")
	void nothingInTheModelBelongsToOneRescueService(final Resource model) throws IOException {
		assertThat(model.getContentAsString(UTF_8))
			.doesNotContainIgnoringCase("medelpad", "sundsvall.se", "polisen.se", "västernorrland")
			.doesNotContain(readMedelpad());
	}

	/** The values in the file of the rescue service that the models were first written for. */
	private static Set<String> readMedelpad() throws IOException {
		final var values = new TreeSet<String>();
		for (final var source : new YamlPropertySourceLoader().load("medelpad", new ClassPathResource("forbund/medelpad.yml"))) {
			final var properties = (EnumerablePropertySource<?>) source;
			for (final var name : properties.getPropertyNames()) {
				if (!NOT_IN_PROCESSES.matcher(name).matches()) {
					values.add(String.valueOf(properties.getProperty(name)));
				}
			}
		}
		return values;
	}
}
