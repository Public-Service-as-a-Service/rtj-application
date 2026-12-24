package se.sundsvall.rtjmanagement;

import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption.DoNotIncludeTests;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.math.BigDecimal;
import java.sql.Blob;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Stream;
import javax.sql.rowset.serial.SerialBlob;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import se.sundsvall.dept44.models.api.paging.PagingAndSortingMetaData;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Kontrollerar alla databärare (klasser under {@code model} med en statisk {@code create()}) mot samma
 * regler: varje fält går att sätta och läsa var för sig, {@code with}-metoden returnerar objektet
 * självt, och {@code equals}, {@code hashCode} och {@code toString} tar hänsyn till rätt fält.
 * Nya databärare tas med automatiskt.
 */
class BeanPropertiesTest {

	static Stream<Class<?>> beans() {
		return new ClassFileImporter()
			.withImportOption(new DoNotIncludeTests())
			.importPackages("se.sundsvall.rtjmanagement")
			.stream()
			.map(JavaClass::reflect)
			.filter(BeanPropertiesTest::isBean)
			.sorted((a, b) -> a.getName().compareTo(b.getName()));
	}

	@Test
	void findsBeans() {
		assertThat(beans()).hasSizeGreaterThan(40);
	}

	@ParameterizedTest
	@MethodSource("beans")
	void gettersSettersAndBuilders(final Class<?> type) throws Exception {
		for (final var field : properties(type)) {
			final var value = sample(field, 1);

			final var setter = accessor(type, "set", field);
			final var builder = accessor(type, "with", field);
			assertThat(setter.isPresent() || builder.isPresent()).as("%s går inte att sätta", field.getName()).isTrue();

			if (setter.isPresent()) {
				final var bean = create(type);
				setter.get().invoke(bean, value);
				assertOnlyChanged(type, bean, field, value);
			}
			if (builder.isPresent()) {
				final var bean = create(type);
				assertThat(builder.get().invoke(bean, value)).as("with: %s", field.getName()).isSameAs(bean);
				assertOnlyChanged(type, bean, field, value);
			}
		}
	}

	@ParameterizedTest
	@MethodSource("beans")
	void equalsHashCodeAndToString(final Class<?> type) throws Exception {
		if (declares(type, "equals", Object.class)) {
			assertThat(populated(type)).isEqualTo(populated(type)).hasSameHashCodeAs(populated(type)).isNotEqualTo(null).isNotEqualTo("text");
			for (final var field : properties(type)) {
				final var changed = populated(type);
				write(field, changed, sample(field, 2));
				assertThat(changed).as("equals ska skilja på %s", field.getName()).isNotEqualTo(populated(type));
			}
		}
		if (declares(type, "toString")) {
			assertThat(populated(type).toString()).startsWith(type.getSimpleName());
		}
	}

	/** Övriga fält får inte påverkas, annars har två fält förväxlats. */
	private static void assertOnlyChanged(final Class<?> type, final Object bean, final Field changed, final Object value) throws Exception {
		assertThat(getter(type, changed).invoke(bean)).as("läsning av %s", changed.getName()).isEqualTo(value);
		for (final var other : properties(type)) {
			if (!other.equals(changed)) {
				assertThat(read(other, bean)).as("%s ändrade %s", changed.getName(), other.getName()).isEqualTo(read(other, create(type)));
			}
		}
	}

	private static boolean isBean(final Class<?> type) {
		return type.getPackageName().endsWith(".model") && Arrays.stream(type.getDeclaredMethods())
			.anyMatch(m -> m.getName().equals("create") && m.getParameterCount() == 0 && Modifier.isStatic(m.getModifiers()));
	}

	private static List<Field> properties(final Class<?> type) {
		return Arrays.stream(type.getDeclaredFields())
			// Transienta fält är interna markeringar och inte egenskaper i modellen.
			.filter(f -> !Modifier.isStatic(f.getModifiers()) && !Modifier.isTransient(f.getModifiers()) && !f.isSynthetic())
			.peek(f -> f.setAccessible(true))
			.toList();
	}

	private static Object create(final Class<?> type) throws Exception {
		return type.getMethod("create").invoke(null);
	}

	private static Object populated(final Class<?> type) throws Exception {
		final var bean = create(type);
		for (final var field : properties(type)) {
			write(field, bean, sample(field, 1));
		}
		return bean;
	}

	private static Object read(final Field field, final Object bean) throws Exception {
		return field.get(bean);
	}

	private static void write(final Field field, final Object bean, final Object value) throws Exception {
		field.set(bean, value);
	}

	private static Optional<Method> accessor(final Class<?> type, final String prefix, final Field field) {
		return names(field, prefix)
			.flatMap(name -> Arrays.stream(type.getMethods())
				.filter(m -> m.getName().equals(name) && Arrays.equals(m.getParameterTypes(), new Class<?>[] {
					field.getType()
				})))
			.findFirst();
	}

	private static Method getter(final Class<?> type, final Field field) {
		return Stream.concat(names(field, "get", "is", "has"), Stream.of(field.getName()))
			.flatMap(name -> Arrays.stream(type.getMethods()).filter(m -> m.getName().equals(name) && m.getParameterCount() == 0))
			.findFirst()
			.orElseThrow(() -> new AssertionError("Läsmetod saknas för " + type.getSimpleName() + "." + field.getName()));
	}

	/** Fältet isProxy kan ha metoder som slutar på både IsProxy och Proxy. */
	private static Stream<String> names(final Field field, final String... prefixes) {
		final var name = field.getName();
		return Arrays.stream(prefixes).flatMap(prefix -> name.startsWith("is") ? Stream.of(prefix + capitalized(name), prefix + name.substring(2)) : Stream.of(prefix + capitalized(name)));
	}

	private static String capitalized(final String name) {
		return Character.toUpperCase(name.charAt(0)) + name.substring(1);
	}

	private static boolean declares(final Class<?> type, final String name, final Class<?>... parameters) {
		return Arrays.stream(type.getDeclaredMethods()).anyMatch(m -> m.getName().equals(name) && Arrays.equals(m.getParameterTypes(), parameters));
	}

	private static Object sample(final Field field, final int n) throws Exception {
		final var type = field.getType();
		if (type == String.class) {
			return field.getName() + n;
		}
		if (type == Boolean.class || type == boolean.class) {
			return n == 1;
		}
		if (type == Integer.class || type == int.class) {
			return n;
		}
		if (type == Long.class || type == long.class) {
			return (long) n;
		}
		if (type == Double.class || type == double.class) {
			return (double) n;
		}
		if (type == BigDecimal.class) {
			return BigDecimal.valueOf(n);
		}
		if (type == LocalDate.class) {
			return LocalDate.of(2026, 1, n);
		}
		if (type == OffsetDateTime.class) {
			return OffsetDateTime.of(2026, 1, n, 0, 0, 0, 0, ZoneOffset.UTC);
		}
		if (type == byte[].class) {
			return new byte[] {
				(byte) n
			};
		}
		if (type.isEnum()) {
			return type.getEnumConstants()[n - 1];
		}
		// Innehållet spelar ingen roll här: fälten jämförs bara med equals.
		if (type == List.class) {
			return List.of(field.getName() + n);
		}
		if (type == Set.class) {
			return Set.of(field.getName() + n);
		}
		if (type == Map.class) {
			return Map.of(field.getName(), n);
		}
		if (type == Blob.class) {
			return new SerialBlob(new byte[] {
				(byte) n
			});
		}
		if (type == PagingAndSortingMetaData.class) {
			return PagingAndSortingMetaData.create().withPage(n);
		}
		if (isBean(type)) {
			return n == 1 ? create(type) : null;
		}
		throw new AssertionError("Lägg till ett exempelvärde för " + type.getName() + " (" + field + ")");
	}
}
