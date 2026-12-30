package se.sundsvall.rtjmanagement.meddelanden.integration.smtp;

import jakarta.mail.Message;
import jakarta.mail.Session;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimeMultipart;
import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.util.List;
import java.util.Properties;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import se.sundsvall.rtjmanagement.meddelanden.integration.Utskick;
import se.sundsvall.rtjmanagement.meddelanden.service.Epost;
import se.sundsvall.rtjmanagement.meddelanden.service.MeddelandeProperties;

import static java.nio.charset.StandardCharsets.ISO_8859_1;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SmtpAdapterTest {

	private FakeServer server;

	@BeforeEach
	void setUp() throws IOException {
		server = new FakeServer();
	}

	@AfterEach
	void tearDown() throws IOException {
		server.socket.close();
	}

	@Test
	void plainEmail() throws Exception {
		final var id = adapter(Kryptering.INGEN, "", "").skickaEpost(utskick("anna@example.org", List.of()));

		final var message = server.message();
		assertThat(server.commands).contains("MAIL FROM:<noreply@provbygden.example>", "RCPT TO:<anna@example.org>").noneMatch(command -> command.startsWith("AUTH"));
		assertThat(message.getFrom()).containsExactly(new InternetAddress("noreply@provbygden.example", "Räddningstjänsten Provbygden", "UTF-8"));
		assertThat(message.getRecipients(Message.RecipientType.TO)).containsExactly(new InternetAddress("anna@example.org"));
		assertThat(message.getSubject()).isEqualTo("Beslut – åäö");
		assertThat(message.getContent().toString().trim()).isEqualTo("Hej! Ärendet är klart.");
		assertThat(id).contains(message.getMessageID()).get().asString().endsWith("@provbygden.example>");
	}

	@Test
	void emailWithAttachmentAndLogin() throws Exception {
		adapter(Kryptering.INGEN, "rtj", "hemligt").skickaEpost(utskick("anna@example.org", List.of(new Epost.Bilaga("Mottagningsbevis egensotning.pdf", "application/pdf", new byte[] {
			1, 2, 3
		}))));

		assertThat(server.commands).anyMatch(command -> command.startsWith("AUTH"));
		final var parts = (MimeMultipart) server.message().getContent();
		assertThat(parts.getCount()).isEqualTo(2);
		assertThat(parts.getBodyPart(1).getFileName()).isEqualTo("Mottagningsbevis egensotning.pdf");
		assertThat(parts.getBodyPart(1).getContentType()).startsWith("application/pdf");
		assertThat(parts.getBodyPart(1).getInputStream().readAllBytes()).containsExactly(1, 2, 3);
	}

	@Test
	void nothingIsSentWhenTheServerCannotEncrypt() {
		assertThatThrownBy(() -> adapter(Kryptering.STARTTLS, "rtj", "hemligt").skickaEpost(utskick("anna@example.org", List.of())))
			.hasMessageContaining("E-postservern tog inte emot meddelandet");

		assertThat(server.commands).noneMatch(command -> command.startsWith("AUTH") || command.startsWith("MAIL"));
	}

	@Test
	void refusedOrInvalidRecipientIsAnError() {
		final var adapter = adapter(Kryptering.INGEN, "", "");

		assertThatThrownBy(() -> adapter.skickaEpost(utskick("finns-inte@example.org", List.of()))).hasMessageContaining("E-postservern tog inte emot meddelandet");
		assertThatThrownBy(() -> adapter.skickaEpost(utskick("anna@example.org, bo@example.org", List.of()))).hasMessageContaining("E-postservern tog inte emot meddelandet");
		assertThat(server.data).isEmpty();
	}

	private SmtpAdapter adapter(final Kryptering kryptering, final String user, final String password) {
		final var properties = new SmtpProperties(server.socket.getInetAddress().getHostAddress(), server.socket.getLocalPort(), user, password, kryptering, 5, 5);
		return new SmtpAdapter(properties, new MeddelandeProperties(true, null, false, null));
	}

	private static Utskick utskick(final String mottagare, final List<Epost.Bilaga> bilagor) {
		return new Utskick("2380", "Räddningstjänsten Provbygden", "noreply@provbygden.example", new Epost(mottagare, "Beslut – åäö", "Hej! Ärendet är klart.", bilagor));
	}

	/** En e-postserver utan kryptering, som sparar det den tar emot. */
	private static final class FakeServer {

		private final ServerSocket socket = new ServerSocket(0, 5, InetAddress.getLoopbackAddress());
		private final List<String> commands = new CopyOnWriteArrayList<>();
		private final StringBuffer data = new StringBuffer();

		FakeServer() throws IOException {
			Thread.ofVirtual().start(() -> {
				while (!socket.isClosed()) {
					try {
						serve();
					} catch (final IOException _) {
						// Klienten kopplade ned, eller så är testet klart.
					}
				}
			});
		}

		private void serve() throws IOException {
			try (var client = socket.accept(); var in = new BufferedReader(new InputStreamReader(client.getInputStream(), ISO_8859_1))) {
				final var out = client.getOutputStream();
				out.write("220 prov\r\n".getBytes(ISO_8859_1));
				for (var line = in.readLine(); line != null; line = in.readLine()) {
					commands.add(line);
					out.write((answer(line) + "\r\n").getBytes(ISO_8859_1));
					if ("DATA".equals(line)) {
						for (var row = in.readLine(); !".".equals(row); row = in.readLine()) {
							data.append(row).append("\r\n");
						}
						out.write("250 mottaget\r\n".getBytes(ISO_8859_1));
					}
				}
			}
		}

		private static String answer(final String line) {
			if (line.startsWith("EHLO")) {
				return "250-prov\r\n250 AUTH PLAIN";
			}
			if (line.startsWith("AUTH")) {
				return "235 inloggad";
			}
			if ("DATA".equals(line)) {
				return "354 skicka";
			}
			return line.contains("finns-inte") ? "550 okänd" : "250 ok";
		}

		MimeMessage message() throws Exception {
			return new MimeMessage(Session.getInstance(new Properties()), new ByteArrayInputStream(data.toString().getBytes(ISO_8859_1)));
		}
	}
}
