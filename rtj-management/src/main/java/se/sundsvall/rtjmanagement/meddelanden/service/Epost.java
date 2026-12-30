package se.sundsvall.rtjmanagement.meddelanden.service;

import java.util.List;

/** Ett e-postmeddelande i ren text. Avsändaren är alltid förbundet och anges därför inte. */
public record Epost(String mottagare, String amne, String text, List<Bilaga> bilagor) {

	public record Bilaga(String namn, String contentType, byte[] innehall) {}

	public Epost(final String mottagare, final String amne, final String text) {
		this(mottagare, amne, text, List.of());
	}
}
