package se.sundsvall.rtjmanagement.meddelanden.integration.smtp;

/** Hur anslutningen till e-postservern skyddas. */
public enum Kryptering {
	/** Krypteras efter anslutningen, vanligen port 587. Kan servern inte kryptera skickas inget. */
	STARTTLS,
	/** Krypterad från början, vanligen port 465. */
	TLS,
	/** Okrypterad. Bara i utveckling. */
	INGEN
}
