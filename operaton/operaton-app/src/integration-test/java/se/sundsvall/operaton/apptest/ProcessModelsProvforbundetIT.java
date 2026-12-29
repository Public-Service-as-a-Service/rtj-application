package se.sundsvall.operaton.apptest;

import org.springframework.test.context.TestPropertySource;

/** The same models and the same tests for another rescue service, a made-up one that spans two counties. */
@TestPropertySource(properties = "forbund=provforbundet")
class ProcessModelsProvforbundetIT extends ProcessModelsIT {

	@Override
	Expected getExpected() {
		return new Expected("Räddningstjänsten Provbygden", "Provbygdens Räddningstjänstförbund", "noreply@provbygden.example", "registrator@polisen.example",
			"Länsstyrelsen i Norra Provlän");
	}
}
