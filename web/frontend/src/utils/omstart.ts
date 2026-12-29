/**
 * När tjänsten startar om svarar webbservern 502, 503 eller 504, eller inte alls, en kort stund.
 * Det betyder inte att användaren är utloggad, så då försöker vi igen i stället för att visa inloggningen.
 */
export const arTillfalligtFel = (fel: unknown): boolean => {
  const status = (fel as { response?: { status?: number } } | null)?.response?.status;
  if (status !== undefined) return status >= 502 && status <= 504;
  return (fel as { isAxiosError?: boolean } | null)?.isAxiosError === true;
};

const vantetid = (forsok: number): number => Math.min(1000 * forsok, 5000);

/** Anropar tills tjänsten svarar. Ett riktigt svar, även 401, avslutar. */
export async function medOmstart<T>(
  anrop: () => Promise<T>,
  vidOmstart: () => void,
  vanta: (ms: number) => Promise<unknown> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<T> {
  for (let forsok = 1; ; forsok++) {
    try {
      return await anrop();
    } catch (fel) {
      if (!arTillfalligtFel(fel)) throw fel;
      vidOmstart();
      await vanta(vantetid(forsok));
    }
  }
}
