/**
 * Fattar ett beslut och sparar handläggarens beslutsdokument.
 *
 * Dokumentet skapas före beslutet och sparas direkt efter. Processmotorn registrerar beslutet någon sekund senare,
 * och ärendetjänsten skapar då ett eget dokument om inget finns. Skapas dokumentet först efter beslutet hinner
 * ärendet få två, och det utan handläggarens motivering kan bli det som visas. Går beslutet inte igenom sparas inget.
 */
export async function beslutaMedDokument<T>(steg: {
  rendera: () => Promise<T>;
  besluta: () => Promise<void>;
  spara: (dokument: T) => Promise<void>;
  vidFel: (fel: Error) => void;
}): Promise<void> {
  const dokument = await steg.rendera().catch((e: Error) => {
    steg.vidFel(e);
    return null;
  });
  await steg.besluta();
  if (dokument) await steg.spara(dokument).catch(steg.vidFel);
}
