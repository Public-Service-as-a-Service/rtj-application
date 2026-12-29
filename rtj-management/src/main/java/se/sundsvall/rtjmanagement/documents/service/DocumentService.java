package se.sundsvall.rtjmanagement.documents.service;

import com.openhtmltopdf.extend.FSSupplier;
import com.openhtmltopdf.outputdevice.helper.BaseRendererBuilder.FontStyle;
import com.openhtmltopdf.outputdevice.helper.ExternalResourceControlPriority;
import com.openhtmltopdf.pdfboxout.PdfRendererBuilder;
import io.pebbletemplates.pebble.PebbleEngine;
import io.pebbletemplates.pebble.loader.ClasspathLoader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.StringWriter;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;
import org.jsoup.Jsoup;
import org.jsoup.helper.W3CDom;
import org.springframework.stereotype.Service;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.rtjmanagement.forbund.Forbund;

import static org.springframework.http.HttpStatus.INTERNAL_SERVER_ERROR;

/**
 * Fills in a template and creates the PDF. The templates are written in Pebble. Every value is escaped, so text from
 * an applicant or a handläggare is always shown as text and never becomes markup.
 */
@Service
public class DocumentService {

	private static final String FONT_FAMILY = "Liberation Sans";
	private static final int REGULAR = 400;
	private static final int BOLD = 700;

	/** Control characters, which may come with pasted text, are not allowed in the document. Line breaks and tabs are. */
	private static final Pattern CONTROL_CHARACTERS = Pattern.compile("[\\p{Cc}&&[^\\n\\r\\t]]");

	private final PebbleEngine engine;
	private final Forbund forbund;

	public DocumentService(final Forbund forbund) {
		this.forbund = forbund;
		final var loader = new ClasspathLoader();
		loader.setPrefix("documents");
		loader.setSuffix(".html");
		this.engine = new PebbleEngine.Builder().loader(loader).autoEscaping(true).defaultLocale(Locale.of("sv", "SE")).build();
	}

	public String renderHtml(final DocumentTemplate template, final Map<String, Object> parameters) {
		try {
			final var writer = new StringWriter();
			engine.getTemplate(template.identifier()).evaluate(writer, withForbund(parameters));
			return CONTROL_CHARACTERS.matcher(writer.toString()).replaceAll("");
		} catch (final IOException e) {
			throw failure(template, e);
		}
	}

	/**
	 * Förbundets uppgifter läggs till här, så att den som beställer ett dokument aldrig kan ange fel avsändare eller
	 * länsstyrelse.
	 */
	private Map<String, Object> withForbund(final Map<String, Object> parameters) {
		final var fastighetsbeteckning = parameters.get("fastighetsbeteckning");
		final var all = new HashMap<>(parameters);
		all.put("forbund", Map.of("namn", forbund.namn(), "formelltNamn", forbund.formelltNamn(), "giltighetEgenSotning", forbund.giltighet().egenSotningText()));
		all.put("lansstyrelse", forbund.lansstyrelseFor(fastighetsbeteckning == null ? null : fastighetsbeteckning.toString()));
		return all;
	}

	public byte[] renderPdf(final DocumentTemplate template, final Map<String, Object> parameters) {
		try {
			return toPdf(renderHtml(template, parameters));
		} catch (final IOException e) {
			throw failure(template, e);
		}
	}

	static byte[] toPdf(final String html) throws IOException {
		final var output = new ByteArrayOutputStream();
		new PdfRendererBuilder()
			.usePdfUaAccessibility(true)
			.useFont(font("LiberationSans-Regular.ttf"), FONT_FAMILY, REGULAR, FontStyle.NORMAL, true)
			.useFont(font("LiberationSans-Bold.ttf"), FONT_FAMILY, BOLD, FontStyle.NORMAL, true)
			// A document must never fetch anything. An image, such as a logo, is embedded in the template as data:.
			.useExternalResourceAccessControl((uri, type) -> String.valueOf(uri).startsWith("data:"), ExternalResourceControlPriority.RUN_BEFORE_RESOLVING_URI)
			.withW3cDocument(new W3CDom().fromJsoup(Jsoup.parse(html)), null)
			.toStream(output)
			.run();
		return output.toByteArray();
	}

	private static FSSupplier<InputStream> font(final String fileName) {
		return () -> DocumentService.class.getResourceAsStream("/documents/fonts/" + fileName);
	}

	private static RuntimeException failure(final DocumentTemplate template, final IOException cause) {
		return Problem.valueOf(INTERNAL_SERVER_ERROR, "Dokumentet '%s' kunde inte skapas: %s".formatted(template.identifier(), cause.getMessage()));
	}
}
