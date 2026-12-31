import { z } from "zod";

/**
 * V5-51 (`specs/butin-procedural.md` §6, ADR 0218) — l'harmonisation, un
 * réglage de la partie : combien d'objets on peut lier à la fois, et le temps
 * qu'il faut pour se lier. Module PUR.
 */

export const LIMITES_DE_LIENS = ["none", "fixed", "grows"] as const;
export type LimiteDeLiens = (typeof LIMITES_DE_LIENS)[number];
export const TEMPS_DU_LIEN = ["instant", "short_rest", "long_rest"] as const;
export type TempsDuLien = (typeof TEMPS_DU_LIEN)[number];
export const LIENS_MIN = 1;
export const LIENS_MAX = 6;
/** La règle du livre : trois objets, un repos court. */
export const LIENS_DU_LIVRE = 3;

export const zHarmonisation = z.strictObject({
  /** `none` : aucun lien à nouer ; `fixed` : `count` au plus ; `grows` : la Volonté en dit le nombre. */
  limit: z.enum(LIMITES_DE_LIENS),
  count: z.number().int().min(LIENS_MIN).max(LIENS_MAX),
  bond: z.enum(TEMPS_DU_LIEN),
});
export type Harmonisation = z.infer<typeof zHarmonisation>;

/** Ce que joue la partie : son réglage, sinon le défaut de ses règles. `grows` n'existe qu'avec une compétence Volonté. */
export function harmonisationDeLaPartie(reglage: Harmonisation | null | undefined, sansClasses: boolean): Harmonisation {
  const h = reglage ?? { limit: sansClasses ? "grows" : "fixed", count: LIENS_DU_LIVRE, bond: "short_rest" };
  return h.limit === "grows" && !sansClasses ? { ...h, limit: "fixed" } : h;
}

/** Trois liens, quatre à Volonté 8, cinq à Volonté 14. */
const PALIERS_DE_VOLONTE = [
  { volonte: 14, liens: 5 },
  { volonte: 8, liens: 4 },
] as const;

/** Combien d'objets liés à la fois ; `null` : pas de limite. */
export function limiteDeLiens(h: Pick<Harmonisation, "limit" | "count">, volonte: number): number | null {
  if (h.limit === "none") return null;
  if (h.limit === "fixed") return h.count;
  return PALIERS_DE_VOLONTE.find((p) => volonte >= p.volonte)?.liens ?? LIENS_DU_LIVRE;
}

/** Une ligne du sac, telle que l'harmonisation la lit. `bonding` : le lien est voulu, il se noue au prochain repos. */
export interface LigneALier {
  id: string;
  attuned?: boolean | undefined;
  bonding?: true | undefined;
}

/** Combien de liens occupe une ligne (un objet lourd à l'âme en compte deux). */
type PoidsDuLien<L> = (ligne: L) => number;

/** Les liens déjà pris, ceux qui se nouent compris ; `sauf` : la ligne qu'on est en train de changer. */
export const liensPris = <L extends LigneALier>(lignes: readonly L[], poids: PoidsDuLien<L>, sauf?: string): number =>
  lignes.reduce((n, l) => (l.id !== sauf && (l.attuned === true || l.bonding === true) ? n + poids(l) : n), 0);

/** Un lien de plus tient-il sous la limite ? */
export const resteUnLien = <L extends LigneALier>(lignes: readonly L[], ligne: L, limite: number | null, poids: PoidsDuLien<L>): boolean =>
  limite === null || liensPris(lignes, poids, ligne.id) + poids(ligne) <= limite;

/** Le geste « se lier » : aussitôt, ou au prochain repos. */
export function ligneQuiSeLie<L extends LigneALier>(ligne: L, bond: TempsDuLien): L {
  if (ligne.attuned === true) return ligne;
  return bond === "instant" ? { ...ligne, attuned: true } : { ...ligne, bonding: true };
}

/** Le geste « se délier » : le lien, ou l'intention de se lier. Rien d'autre ne change sur la ligne. */
export function ligneDeliee<L extends LigneALier>(ligne: L): L {
  const { bonding, ...reste } = ligne;
  void bonding;
  return { ...reste, attuned: false } as L;
}

/** Ce repos suffit-il à nouer un lien ? Un repos long vaut un repos court. */
export const reposSuffit = (bond: TempsDuLien, repos: "short" | "long"): boolean => bond !== "long_rest" || repos === "long";

/** Les liens voulus, noués par ce repos ; `null` si aucun ne se noue. */
export function nouerLesLiens<L extends LigneALier>(lignes: readonly L[], h: Pick<Harmonisation, "bond">, repos: "short" | "long"): { lignes: L[]; noues: L[] } | null {
  if (!reposSuffit(h.bond, repos)) return null;
  const noues: L[] = [];
  const apres = lignes.map((l) => {
    if (l.bonding !== true) return l;
    const { bonding, ...reste } = l;
    void bonding;
    const lie = { ...reste, attuned: true } as L;
    noues.push(lie);
    return lie;
  });
  return noues.length > 0 ? { lignes: apres, noues } : null;
}

/**
 * La limite a baissé (le réglage, une Volonté perdue) : combien de liens rompre. Aucun ne se rompt tout seul : la
 * personne choisit ceux qu'elle garde, et d'ici là rien de nouveau ne se lie. Zéro : tout tient.
 */
export function liensEnTrop<L extends LigneALier>(lignes: readonly L[], limite: number | null, poids: PoidsDuLien<L>): number {
  return limite === null ? 0 : Math.max(0, liensPris(lignes, poids) - limite);
}
