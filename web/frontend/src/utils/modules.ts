/**
 * Errand modules (types). Single source of truth for the side-nav sub-items and
 * the per-module list scoping. Add a module here and it appears in the nav and
 * becomes selectable in the errand lists — currently only egensotning exists.
 */
export interface ErrandModule {
  /** URL slug used in `?module=` */
  slug: string;
  /** Display label */
  label: string;
  /** rtj-management errand type */
  typeSlug: string;
}

export const ERRAND_MODULES: ErrandModule[] = [
  { slug: "egensotning", label: "Egensotning", typeSlug: "EGENSOTNING" },
  { slug: "explosiv-vara", label: "Explosiv vara", typeSlug: "EXPLOSIV_VARA" },
  { slug: "brandfarlig-vara", label: "Brandfarlig vara", typeSlug: "BRANDFARLIG_VARA" },
  { slug: "tillsyn", label: "Tillsyn", typeSlug: "TILLSYN" },
  { slug: "remisser", label: "Remisser", typeSlug: "REMISSYTTRANDE" },
  { slug: "tips", label: "Tips och bedömning", typeSlug: "TIPS" },
  { slug: "dokumentation", label: "Dokumentation", typeSlug: "DOKUMENTATION" },
  { slug: "andringar", label: "Ändringar och anmälningar", typeSlug: "ANDRING" },
  { slug: "overklaganden", label: "Överklaganden", typeSlug: "OVERKLAGAN" },
];

/** Ärendetyper som är tillstånd enligt LBE (egen vy och egen handläggning). */
export const TILLSTAND_TYPSLUGS = ["EXPLOSIV_VARA", "BRANDFARLIG_VARA"];
export const arTillstand = (typeSlug?: string) => !!typeSlug && TILLSTAND_TYPSLUGS.includes(typeSlug);

export const moduleBySlug = (slug: string | null): ErrandModule | undefined =>
  slug ? ERRAND_MODULES.find(m => m.slug === slug) : undefined;
