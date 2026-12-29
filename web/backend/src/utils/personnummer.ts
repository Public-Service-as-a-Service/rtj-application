/**
 * Maskerar ett id-nummer i ett dokument om det är ett personnummer. En enskild firma har ägarens personnummer som
 * organisationsnummer, så även organisationsnummer kontrolleras. Riktiga organisationsnummer har minst 20 där
 * personnumret har månaden, och visas i sin helhet.
 */
export const maskeraIdnummer = (nummer?: string | null): string => {
  const siffror = (nummer ?? '').replace(/\D/g, '');
  const korta = siffror.length === 12 ? siffror.slice(2) : siffror;
  const arPerson = korta.length === 10 && Number(korta.slice(2, 4)) < 20;
  return arPerson ? `${siffror.slice(0, -4)}-XXXX` : (nummer ?? '');
};
