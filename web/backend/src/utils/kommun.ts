/**
 * Kommunen som en fastighet ligger i: beteckningen börjar med kommunens namn, som kan ha flera ord
 * ("UPPLANDS VÄSBY VILUNDA 1:1"). undefined när beteckningen saknas eller hör till en annan kommun.
 */
export function kommunForFastighet(beteckning: string | null | undefined, kommuner: readonly string[]): string | undefined {
  const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toUpperCase();
  const b = `${norm(beteckning ?? '')} `;
  return kommuner.find(k => b.startsWith(`${norm(k)} `));
}
