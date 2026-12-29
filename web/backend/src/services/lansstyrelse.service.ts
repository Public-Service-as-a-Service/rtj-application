import { forbund, lansstyrelseFor } from '@/config/forbund';
import { AnlaggningService } from './anlaggning.service';
import { ErrandService } from './errand.service';

/** Länsstyrelsen för ett ärende: anläggningens kommun, annars fastigheten i ansökan. */
export async function lansstyrelseForArende(e: { id?: string; typeSlug?: string }): Promise<string> {
  // Utan uppslag när svaret är detsamma i hela förbundet.
  if (new Set(forbund().kommuner.map(k => k.lansstyrelseKortnamn)).size === 1 || !e.id) return lansstyrelseFor(undefined);
  const a = new AnlaggningService().forArende(e.id);
  if (a) return lansstyrelseFor(a.kommun);
  const errands = new ErrandService();
  const uppgifter = e.typeSlug === 'EGENSOTNING'
    ? await errands.getDetails(e.id).catch(() => null)
    : (await errands.getTillstand(e.id, e.typeSlug))?.details;
  return lansstyrelseFor((uppgifter as { fastighetsbeteckning?: string } | null | undefined)?.fastighetsbeteckning);
}
