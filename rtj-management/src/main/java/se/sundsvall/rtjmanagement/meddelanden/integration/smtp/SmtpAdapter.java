package se.sundsvall.rtjmanagement.meddelanden.integration.smtp;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.io.UnsupportedEncodingException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Properties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;
import se.sundsvall.dept44.problem.Problem;
import se.sundsvall.rtjmanagement.meddelanden.integration.Meddelandeadapter;
import se.sundsvall.rtjmanagement.meddelanden.integration.Utskick;
import se.sundsvall.rtjmanagement.meddelanden.service.MeddelandeProperties;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.springframework.http.HttpStatus.BAD_GATEWAY;
import static org.springframework.util.StringUtils.hasText;

/** En vanlig e-postserver, för förbund utan tillgång till Messaging. */
@Component
class SmtpAdapter implements Meddelandeadapter {

	private static final Logger LOG = LoggerFactory.getLogger(SmtpAdapter.class);

	private final SmtpProperties properties;
	private final boolean utveckling;

	SmtpAdapter(final SmtpProperties properties, final MeddelandeProperties meddelandeProperties) {
		this.properties = properties;
		this.utveckling = meddelandeProperties.utveckling();
	}

	@Override
	public String namn() {
		return "smtp";
	}

	@Override
	public List<String> fel() {
		final var fel = new ArrayList<String>();
		if (!hasText(properties.host())) {
			fel.add("SMTP_HOST saknas");
		}
		if (hasText(properties.user()) != hasText(properties.password())) {
			fel.add("SMTP_USER och SMTP_PASSWORD måste anges tillsammans");
		}
		if (properties.kryptering() == null) {
			fel.add("SMTP_KRYPTERING saknas");
		}
		if (properties.kryptering() == Kryptering.INGEN && !utveckling) {
			fel.add("SMTP_KRYPTERING=ingen får bara användas i utveckling");
		}
		return fel;
	}

	@Override
	public Optional<String> skickaEpost(final Utskick utskick) {
		final var sender = sender(utskick.avsandaradress());
		try {
			final var message = message(sender, utskick);
			sender.send(message);
			return Optional.ofNullable(message.getMessageID());
		} catch (final MailException | MessagingException | UnsupportedEncodingException e) {
			LOG.warn("E-postservern tog inte emot meddelandet", e);
			throw Problem.valueOf(BAD_GATEWAY, "E-postservern tog inte emot meddelandet");
		}
	}

	private static MimeMessage message(final JavaMailSenderImpl sender, final Utskick utskick) throws MessagingException, UnsupportedEncodingException {
		final var epost = utskick.epost();
		final var message = sender.createMimeMessage();
		final var helper = new MimeMessageHelper(message, !epost.bilagor().isEmpty(), UTF_8.name());
		helper.setFrom(utskick.avsandaradress(), utskick.avsandarnamn());
		helper.setTo(epost.mottagare());
		helper.setSubject(epost.amne());
		helper.setText(epost.text());
		for (final var bilaga : epost.bilagor()) {
			helper.addAttachment(bilaga.namn(), new ByteArrayResource(bilaga.innehall()), bilaga.contentType());
		}
		return message;
	}

	private JavaMailSenderImpl sender(final String avsandaradress) {
		final var sender = new JavaMailSenderImpl();
		sender.setHost(properties.host());
		sender.setPort(properties.port());
		if (hasText(properties.user())) {
			sender.setUsername(properties.user());
			sender.setPassword(properties.password());
		}
		sender.setJavaMailProperties(settings(avsandaradress));
		return sender;
	}

	private Properties settings(final String avsandaradress) {
		final var settings = new Properties();
		// Studsar går till avsändaren, och meddelandets id får avsändarens domän i stället för serverns namn.
		settings.setProperty("mail.from", avsandaradress);
		settings.setProperty("mail.smtp.auth", String.valueOf(hasText(properties.user())));
		settings.setProperty("mail.smtp.starttls.enable", String.valueOf(properties.kryptering() == Kryptering.STARTTLS));
		settings.setProperty("mail.smtp.starttls.required", String.valueOf(properties.kryptering() == Kryptering.STARTTLS));
		settings.setProperty("mail.smtp.ssl.enable", String.valueOf(properties.kryptering() == Kryptering.TLS));
		settings.setProperty("mail.smtp.ssl.checkserveridentity", "true");
		settings.setProperty("mail.smtp.connectiontimeout", millis(properties.connectTimeout()));
		settings.setProperty("mail.smtp.timeout", millis(properties.readTimeout()));
		settings.setProperty("mail.smtp.writetimeout", millis(properties.readTimeout()));
		return settings;
	}

	private static String millis(final int seconds) {
		return String.valueOf(Duration.ofSeconds(seconds).toMillis());
	}
}
