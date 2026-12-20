/**
 * V4-197 (Instruction, Manœuvre tactique ; esquisse A du 20 décembre) — un
 * ordre donné à un allié : il reçoit sa propre offre de réaction. Une
 * activation `ally_offer` vise deux créatures, l'allié (du camp de celui qui
 * ordonne) et l'ennemi (l'autre camp) :
 *
 * - `attack` : l'allié attaque l'ennemi avec sa Réaction (son arme, ou son bloc
 *   pour un PNJ), le dé de l'ordre en plus aux dégâts s'il touche ;
 * - `half_move` : l'allié se déplace de la moitié de sa Vitesse, sans attaque
 *   d'Opportunité de l'ennemi (la carte de la danse, à la table).
 *
 * À la table, l'offre se pose sous la ligne de l'allié (`reaction:<règle>:<ennemi>`) :
 * sa joueuse répond, le MJ pour un PNJ allié. En solo, un compagnon répond d'office.
 * Les règles de ces offres sont des clés du moteur, sans « : » : `ordre-de-frapper-d<faces>`
 * et `ordre-de-deplacement`.
 */
import { choixExaltants, deplacementExaltantDOffice } from "./deplacementExaltant";
import { CONTACT_METRES, type Point } from "./geometry";
import { sortDeLAllongeEnChemin } from "./opportunite";
import type { PlaceDuDemiDeplacement } from "./vengeurImplacable";
import type { SpacePlan } from "../worldgen/spacePlan";

export const ORDRE_DE_FRAPPER = "ordre-de-frapper";
export const ORDRE_DE_DEPLACEMENT = "ordre-de-deplacement";

export function regleDeLOrdre(offre: { kind: "attack"; faces: number } | { kind: "half_move" }): string {
  return offre.kind === "attack" ? `${ORDRE_DE_FRAPPER}-d${Math.max(1, Math.round(offre.faces))}` : ORDRE_DE_DEPLACEMENT;
}

/** Les faces du dé d'un ordre de frapper ; `null` : une autre règle. */
export function deDeLOrdre(regle: string): number | null {
  const m = new RegExp(`^${ORDRE_DE_FRAPPER}-d(\\d{1,2})$`).exec(regle);
  return m ? Number(m[1]) : null;
}

export const estUnOrdreDeDeplacement = (regle: string): boolean => regle === ORDRE_DE_DEPLACEMENT;

/** L'allié et l'ennemi parmi les cibles : l'allié du camp de celui qui ordonne (lui exclu), l'ennemi de l'autre. */
export function allieEtEnnemi<T extends { id: string; allie: boolean }>(cibles: readonly T[], p: { camp: boolean; auteur: string | null }): { allie: T; ennemi: T } | null {
  const allie = cibles.find((c) => c.allie === p.camp && c.id !== p.auteur);
  const ennemi = cibles.find((c) => c.allie !== p.camp);
  return allie && ennemi ? { allie, ennemi } : null;
}

/** Les alliés qu'une suite peut viser (`follow_up_other.allies`) : le camp de l'auteur, debout, lui exclu. */
export function alliesDuCoup<T extends { id: string; nom: string; allie: boolean; pv: number | null }>(lignes: readonly T[], p: { auteur: string | null; camp: boolean }): { id: string; nom: string }[] {
  return lignes.filter((l) => l.allie === p.camp && l.id !== p.auteur && (l.pv ?? 1) > 0).map((l) => ({ id: l.id, nom: l.nom }));
}

/**
 * Le replacement sur ordre ne provoque pas d'attaque d'Opportunité de la cible de l'attaque ; les autres ennemis,
 * eux, le peuvent (règle de la manœuvre). La marque, sur la ligne de l'allié, dit qui l'épargne pendant ce tour :
 * `<tour>|<ennemi>`. Le MJ qui pose ensuite le jeton d'un PNJ allié la trouve au pas.
 */
export const CLE_REPLACEMENT_SUR_ORDRE = "replace-sur-ordre";

export function poserReplacementSurOrdre(once: Readonly<Record<string, string>>, tour: string, ennemiId: string): Record<string, string> {
  return { ...once, [CLE_REPLACEMENT_SUR_ORDRE]: `${tour}|${ennemiId}` };
}

/** L'ennemi que le pas de ce tour n'expose pas ; `null` sans replacement sur ordre ce tour-ci. */
export function epargneDuReplacement(once: Readonly<Record<string, string>>, tour: string): string | null {
  const v = once[CLE_REPLACEMENT_SUR_ORDRE];
  if (!v) return null;
  const i = v.indexOf("|");
  return i > 0 && v.slice(0, i) === tour && i < v.length - 1 ? v.slice(i + 1) : null;
}

/**
 * Le solo (esquisse A, le compagnon répond d'office) : sur le plan de la pièce, le compagnon s'écarte des ennemis de
 * la moitié de sa Vitesse, comme la danse jouée d'office. Il ne prend pas un pas qui quitterait le contact d'un AUTRE
 * ennemi (celui-là garde son attaque d'Opportunité) : il reste alors en place. `null` : rien ne bouge.
 */
export function replacementDuCompagnon(p: {
  plan: SpacePlan;
  at: Readonly<Record<string, Point>>;
  compagnonId: string;
  ciblePargneeId: string;
  metres: number;
  ennemis: readonly { id: string; label: string }[];
}): { place: PlaceDuDemiDeplacement } | { reste: "expose" | "acule" } {
  const depuis = p.at[p.compagnonId];
  if (!depuis) return { reste: "acule" };
  const c = choixExaltants({ at: p.at, bardeId: p.compagnonId, metresBarde: p.metres, sourceId: p.ciblePargneeId, ennemis: p.ennemis, allies: [], porteeAllieM: 0, plan: p.plan });
  const place = deplacementExaltantDOffice(c).barde;
  if (!place) return { reste: "acule" };
  const expose = p.ennemis.some((e) => {
    const ou = p.at[e.id];
    return e.id !== p.ciblePargneeId && ou !== undefined && sortDeLAllongeEnChemin({ depuis, vers: place.point, ennemi: ou, allonge: CONTACT_METRES });
  });
  return expose ? { reste: "expose" } : { place };
}
