/**
 * Alla utskick från tjänsten. Övriga moduler, webbens backend (genom {@code /emails}) och processmotorn säger vad som
 * ska
 * skickas och till vem, men vet inte hur det skickas.
 *
 * Adaptrarna i {@code integration} skickar på var sitt sätt. Förbundets fil anger vilken som används. En ny adapter är
 * en ny
 * {@link se.sundsvall.rtjmanagement.meddelanden.integration.Meddelandeadapter} som Spring hittar.
 */
@ApplicationModule(displayName = "Meddelanden")
package se.sundsvall.rtjmanagement.meddelanden;

import org.springframework.modulith.ApplicationModule;
