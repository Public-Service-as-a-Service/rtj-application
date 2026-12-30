package se.sundsvall.rtjmanagement.meddelanden.integration.messaging.configuration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** Tiderna är i sekunder. */
@ConfigurationProperties("integration.messaging")
public record MessagingProperties(String url, int connectTimeout, int readTimeout) {}
