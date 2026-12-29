/** AD-grupper. Filen har inga beroenden, så att den kan användas av både inställningarna och inloggningen. */
export const normaliseraGrupp = (grupp?: string | null): string =>
  (grupp ?? '').trim().replace(/^['"‘’“”]+|['"‘’“”]+$/g, '').toLowerCase();

/**
 * SAML attribute values for groups can be a single string, a comma-separated
 * string or an array. Return a clean list of group names.
 */
export const parseGroups = (raw: unknown): string[] => {
  if (!raw) return [];
  const list = Array.isArray(raw) ? raw : String(raw).split(',');
  return list.map(g => String(g).trim()).filter(Boolean);
};

/** Om någon av användarens grupper finns i inställningen (kommaseparerad lista). */
export const harGrupp = (grupper: string[] | undefined, installning: string | undefined): boolean => {
  const tillatna = parseGroups(installning).map(normaliseraGrupp);
  return (grupper ?? []).some(g => tillatna.includes(normaliseraGrupp(g)));
};

/** Fel i gruppernas inställningar. Tjänsten startar inte om listan har något i sig. */
export const gruppfel = (env: Record<string, string | undefined> = process.env): string[] =>
  parseGroups(env.CHEF_GROUP)
    .filter(g => !harGrupp([g], env.ADMIN_GROUP))
    .map(g => `CHEF_GROUP: ${g} måste också finnas i ADMIN_GROUP, annars kan chefen inte handlägga.`);
