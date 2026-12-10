import { donPris } from "./faveursEpiques";

/**
 * V4-136 — l'occultiste joué en code : les Manifestations occultes qui portent
 * sur « l'un de vos sorts mineurs » (désigné par le choix `cantrip` de la
 * manifestation, jamais accordé une seconde fois) et la Vigueur fiélonne. Le
 * reste est en données (sorts sans emplacement, modificateurs, réactions).
 */

export const DECHARGE_DECHIRANTE = "eldritch-invocation-agonizing-blast";
export const LANCE_OCCULTE = "eldritch-invocation-eldritch-spear";
export const DECHARGE_REPULSIVE = "eldritch-invocation-repelling-blast";
export const VIGUEUR_FIELONNE = "eldritch-invocation-fiendish-vigor";

/** Les sorts mineurs qu'une manifestation désigne, une réponse par prise (`<choix>.<manifestation>.cantrip`). */
export function sortsDesignes(choix: Readonly<Record<string, unknown>>, manifestation: string): string[] {
  const suffixe = `.${manifestation}.cantrip`;
  return Object.entries(choix)
    .filter(([k]) => k.endsWith(suffixe))
    .flatMap(([, v]) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === "string") : []));
}

/** Décharge déchirante : le modificateur de Charisme s'ajoute aux dégâts du sort mineur désigné. */
export function bonusDeDechargeDechirante(choix: Readonly<Record<string, unknown>>, sort: string, modCharisme: number): number {
  return sortsDesignes(choix, DECHARGE_DECHIRANTE).includes(sort) ? modCharisme : 0;
}

/** Lance occulte : la portée du sort mineur désigné augmente de 9 m par niveau d'occultiste. */
export function porteeDeLanceOcculte(choix: Readonly<Record<string, unknown>>, sort: string, niveauOccultiste: number): number {
  return sortsDesignes(choix, LANCE_OCCULTE).includes(sort) ? 9 * niveauOccultiste : 0;
}

const TAILLES_REPOUSSABLES = new Set(["tiny", "small", "medium", "large"]);

/**
 * Décharge répulsive : touchée par le sort mineur désigné, une cible de taille G
 * ou inférieure peut être repoussée de 3 m. Taille inconnue : repoussable (le
 * MJ tranche). Rend la distance, 0 sinon.
 */
export function repousseParDecharge(choix: Readonly<Record<string, unknown>>, sort: string, tailleCible: string | undefined): number {
  if (!sortsDesignes(choix, DECHARGE_REPULSIVE).includes(sort)) return 0;
  return tailleCible === undefined || TAILLES_REPOUSSABLES.has(tailleCible) ? 3 : 0;
}

/** Vigueur fiélonne : simulacre de vie lancé sans emplacement par la manifestation, le dé au maximum. */
export function vigueurFielonne(choix: Readonly<Record<string, unknown>>, sort: string, sansEmplacement: boolean): boolean {
  return sansEmplacement && sort === "false-life" && donPris(choix, VIGUEUR_FIELONNE);
}
