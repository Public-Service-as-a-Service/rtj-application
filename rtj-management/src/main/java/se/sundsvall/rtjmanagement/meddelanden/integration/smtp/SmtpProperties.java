package se.sundsvall.rtjmanagement.meddelanden.integration.smtp;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Förbundets egen e-postserver. Användare och lösenord är tomma om servern inte kräver inloggning. Tiderna är i
 * sekunder.
 */
@ConfigurationProperties("integration.smtp")
public record SmtpProperties(String host, int port, String user, String password, Kryptering kryptering, int connectTimeout, int readTimeout) {}
