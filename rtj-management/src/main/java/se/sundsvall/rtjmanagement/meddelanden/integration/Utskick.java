package se.sundsvall.rtjmanagement.meddelanden.integration;

import se.sundsvall.rtjmanagement.meddelanden.service.Epost;

/** E-post som är klar att skicka, med rätt mottagare för miljön. */
public record Utskick(String municipalityId, String avsandarnamn, String avsandaradress, Epost epost) {}
