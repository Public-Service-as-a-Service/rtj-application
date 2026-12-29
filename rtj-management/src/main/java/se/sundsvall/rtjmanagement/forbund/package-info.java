/**
 * Förbundet som installationen tillhör: namn, avsändare, kommuner och länsstyrelser. Uppgifterna kommer från
 * {@code forbund/<förbund>.yml} i repots rot, som byggs in i tjänsten. Filen väljs med {@code FORBUND}.
 */
@ApplicationModule(displayName = "Förbund")
package se.sundsvall.rtjmanagement.forbund;

import org.springframework.modulith.ApplicationModule;
