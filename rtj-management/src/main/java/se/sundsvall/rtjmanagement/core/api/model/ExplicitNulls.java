package se.sundsvall.rtjmanagement.core.api.model;

import java.util.HashSet;
import java.util.Set;
import java.util.function.Consumer;

/**
 * Håller reda på vilka fält som skickats med värdet {@code null} i en förfrågan, så att de kan skiljas
 * från fält som inte skickats alls. Fylls på av modellens setters, som bara anropas för fält som finns i
 * förfrågan. Modellen ska ha den i ett {@code transient} fält: den är ingen egenskap i API:t.
 */
public final class ExplicitNulls {

	private final Set<String> fields = new HashSet<>();

	public void track(final String field, final Object value) {
		if (value == null) {
			fields.add(field);
		} else {
			fields.remove(field);
		}
	}

	/**
	 * Skriver värdet till målet om det finns, eller tömmer målet om fältet skickats som {@code null}.
	 * Ett fält som inte skickats lämnas orört.
	 */
	public <T> void apply(final String field, final T value, final Consumer<T> target) {
		if (value != null || fields.contains(field)) {
			target.accept(value);
		}
	}
}
