/**
 * Webbens egen nyckel till ärendetjänsten (NYCKEL_WEBB), som nekar anrop utan den.
 * Filen har inga beroenden, så att reglerna kan testas för sig (test/nyckel.test.ts).
 */
type Env = Record<string, string | undefined>;

const varde = (env: Env, namn: string): string => (env[namn] ?? '').trim();

/** Namn utan punkt finns bara på det interna Docker-nätet. Utanför det krävs HTTPS, annars går nyckeln i klartext. */
const krypteradEllerIntern = (adress: string): boolean => {
  if (!URL.canParse(adress)) return false;
  const { protocol, hostname } = new URL(adress);
  return protocol === 'https:' || (protocol === 'http:' && (!hostname.includes('.') || hostname === '127.0.0.1'));
};

/** Fel i inställningarna. Tjänsten startar inte om listan har något i sig. */
export const nyckelfel = (env: Env = process.env): string[] => {
  const fel: string[] = [];
  if (!/^[\x21-\x7e]{32,}$/.test(varde(env, 'NYCKEL_WEBB'))) {
    fel.push('NYCKEL_WEBB saknas eller är för kort. Skapa den med: openssl rand -hex 32');
  }
  if (!krypteradEllerIntern(varde(env, 'RTJ_MANAGEMENT_BASE_URL'))) {
    fel.push('RTJ_MANAGEMENT_BASE_URL måste börja med https:// när ärendetjänsten ligger utanför det interna nätet');
  }
  return fel;
};
