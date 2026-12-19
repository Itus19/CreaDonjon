/**
 * V4-152 — l'abri (SRD 5.2.1, « Abri »), en fonctions PURES. Partiel : +2 à
 * la CA et aux sauvegardes de Dextérité ; important : +5 ; total : la cible
 * ne peut pas être visée directement (`null`). Deux abris ne s'additionnent
 * pas : seul le plus fort compte, qu'il vienne du plan (`planCover.ts`) ou
 * d'une règle (cible de modificateur `cover`, portée par une aura).
 */

export const ABRI_PARTIEL = 2;
export const ABRI_IMPORTANT = 5;
/** La cible de modificateur de l'abri reçu d'une règle : `{ target: "cover", op: "max", value: 2 | 5 }`. */
export const CIBLE_ABRI = "cover";

/** Le meilleur abri que donnent des modificateurs `cover` : 0, 2 ou 5 (une valeur entre deux se range au cran du dessous). */
export function abriDesModificateurs(mods: readonly { target: string; op: string; value?: number }[]): number {
  const meilleur = Math.max(0, ...mods.filter((m) => m.target === CIBLE_ABRI && (m.op === "max" || m.op === "set" || m.op === "add")).map((m) => m.value ?? 0));
  return meilleur >= ABRI_IMPORTANT ? ABRI_IMPORTANT : meilleur >= ABRI_PARTIEL ? ABRI_PARTIEL : 0;
}

/** Le plus fort de plusieurs abris (bonus à la CA) ; `null` (abri total) l'emporte sur tout. */
export function abriLePlusFort(...bonus: (number | null)[]): number | null {
  if (bonus.some((b) => b === null)) return null;
  return Math.max(0, ...(bonus as number[]));
}

/**
 * V4-118 (H10) — ignorer l'abri d'une cible. Une règle (un don du contenu personnel, une règle maison) pose un
 * drapeau : `cover.ignore` (toute attaque), `cover.ignore.ranged_weapon` (une attaque d'arme à distance) ou
 * `cover.ignore.spell_attack` (une attaque de sort). L'abri partiel et l'abri important ne comptent plus ;
 * l'abri total, lui, interdit toujours de viser la cible.
 */
export const GENRES_D_ABRI_IGNORE = ["all", "ranged_weapon", "spell_attack"] as const;
export type AbriIgnore = (typeof GENRES_D_ABRI_IGNORE)[number];
export type GenreDAttaque = "melee_weapon" | "ranged_weapon" | "spell_attack";

/** La cible de modificateur d'un genre : `cover.ignore` pour `all`, `cover.ignore.<genre>` sinon. */
export function cibleDAbriIgnore(genre: AbriIgnore): string {
  return genre === "all" ? "cover.ignore" : `cover.ignore.${genre}`;
}

/** Vrai si l'attaque de ce genre ne voit pas l'abri partiel ou important de sa cible. */
export function abriIgnorePour(ignores: readonly AbriIgnore[] | undefined, attaque: GenreDAttaque): boolean {
  return (ignores ?? []).some((g) => g === "all" || g === attaque);
}

/** Le bonus d'abri qui reste après la règle : 0 si l'attaque l'ignore, l'abri total (`null`) jamais. */
export function abriApresLesRegles(bonus: number | null, ignores: readonly AbriIgnore[] | undefined, attaque: GenreDAttaque): number | null {
  if (bonus === null) return null;
  return abriIgnorePour(ignores, attaque) ? 0 : bonus;
}

export function nomDeLAbri(bonus: number): string | null {
  return bonus >= ABRI_IMPORTANT ? "Abri important" : bonus >= ABRI_PARTIEL ? "Abri partiel" : null;
}

/**
 * Châtiment de protection (Dévotion 15) : « chaque fois que vous lancez
 * Châtiment divin, vous-même et vos alliés bénéficiez d'un Abri partiel dans
 * votre Aura de protection jusqu'au début de votre tour suivant ». Une marque
 * sur la ligne du paladin, qui tombe au début de son tour suivant
 * (`expiredMasteryMarkers`, comme Esquiver) ; l'aura de la règle ne s'allume
 * que tant qu'elle est là (`while_conditions`).
 */
export const CHATIMENT_DE_PROTECTION = "devotion-smite-of-protection";
export const MARQUE_CHATIMENT_DE_PROTECTION = "protective-smite";
const CHATIMENTS_DIVINS: ReadonlySet<string> = new Set(["divine-smite", "paladin-paladins-smite"]);

/** La marque qu'une activation pose sur son auteur, selon ses aptitudes ; `null` : aucune. */
export function marqueApresActivation(p: { ruleKey: string; features: readonly string[] }): string | null {
  return CHATIMENTS_DIVINS.has(p.ruleKey) && p.features.includes(CHATIMENT_DE_PROTECTION) ? MARQUE_CHATIMENT_DE_PROTECTION : null;
}
