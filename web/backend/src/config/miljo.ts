/**
 * Miljöerna: utveckling, test och produktion. MILJO styr vad som får vara påhittat och vem som får e-post.
 * Filen har inga beroenden, så att reglerna kan testas för sig (test/miljo.test.ts).
 */
export type Miljo = 'utveckling' | 'test' | 'produktion';
export type AppMode = 'demo' | 'ad' | 'prod';
type Env = Record<string, string | undefined>;

const MILJOER: readonly string[] = ['utveckling', 'test', 'produktion'];

const varde = (env: Env, namn: string): string => (env[namn] ?? '').trim();

export const miljo = (env: Env = process.env): Miljo => {
  const m = varde(env, 'MILJO').toLowerCase();
  if (!MILJOER.includes(m)) throw new Error(`MILJO måste vara utveckling, test eller produktion (är "${m}")`);
  return m as Miljo;
};

/**
 * Läget följer av miljön. Bara utveckling kan välja: demo (påhittade tjänster, standard) eller ad (riktiga via WSO2).
 */
export const lageForMiljo = (env: Env = process.env): AppMode => {
  const m = miljo(env);
  if (m === 'produktion') return 'prod';
  if (m === 'test') return 'ad';
  return varde(env, 'APP_MODE').toLowerCase() === 'ad' ? 'ad' : 'demo';
};

/** Fel i miljöns inställningar. Tjänsten startar inte om listan har något i sig. */
export const miljofel = (env: Env = process.env): string[] => {
  let m: Miljo;
  try {
    m = miljo(env);
  } catch (e) {
    return [(e as Error).message];
  }
  const fel: string[] = [];
  const omdirigering = varde(env, 'EPOST_OMDIRIGERAS_TILL');
  const lage = varde(env, 'APP_MODE').toLowerCase();

  if (m !== 'produktion' && !omdirigering) {
    fel.push('EPOST_OMDIRIGERAS_TILL saknas. Bara produktion får skicka till riktiga mottagare.');
  }
  if (lage && lage !== lageForMiljo(env)) {
    fel.push(`APP_MODE=${lage} går inte i miljön ${m}. Ta bort APP_MODE.`);
  }
  if (m === 'produktion') {
    if (omdirigering) fel.push('EPOST_OMDIRIGERAS_TILL får inte vara satt i produktion, då når e-posten inte medborgarna.');
    // Utan OneGate faller medborgarnas inloggning tillbaka på den påhittade.
    for (const namn of ['SAML_CITIZEN_ENTRY_SSO', 'SAML_CITIZEN_IDP_PUBLIC_CERT', 'SAML_CITIZEN_CALLBACK_URL']) {
      if (!varde(env, namn)) fel.push(`${namn} saknas. Produktion kräver riktig inloggning med BankID.`);
    }
  }
  return fel;
};

export interface Epost {
  till: string;
  amne: string;
}

/** Vem e-posten går till i den här miljön. Den tänkta mottagaren står kvar i ämnesraden. */
export const adressera = (epost: Epost, env: Env = process.env): Epost => {
  if (miljo(env) === 'produktion') return epost;
  const egen = varde(env, 'EPOST_OMDIRIGERAS_TILL');
  if (!egen) throw new Error('EPOST_OMDIRIGERAS_TILL saknas, e-posten skickas inte');
  if (egen.toLowerCase() === epost.till.toLowerCase()) return epost;
  return { till: egen, amne: `[Till ${epost.till}] ${epost.amne}` };
};
