package se.sundsvall.rtjmanagement;

import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;

/**
 * Bevakar modulgränserna. Testet faller om en modul använder en annan moduls interna klasser
 * eller om moduler beror på varandra i en cirkel. Kräver varken databas eller Spring-kontext.
 */
class ModulithVerificationTest {

	@Test
	void verifyModuleBoundaries() {
		ApplicationModules.of(Application.class).verify();
	}
}
