/**
 * V4-197 (Rossée de racines) — une botte en plus de celle de l'arme : quand le porteur touche à SON tour avec une arme de
 * corps à corps lourde ou polyvalente, il peut aussi activer la Poussée ou le Renversement (cibles de modificateur
 * `weapon_mastery.extra.push` et `weapon_mastery.extra.topple`), en plus de la botte qu'il emploie déjà. Fonctions PURES.
 */
export const BOTTES_EN_PLUS = ["push", "topple"] as const;
export type BotteEnPlus = (typeof BOTTES_EN_PLUS)[number];

/** La cible de modificateur d'une botte en plus. */
export const cibleDeBotteEnPlus = (b: BotteEnPlus): string => `weapon_mastery.extra.${b}`;

/**
 * La botte en plus jouée par cette attaque, ou rien : choisie, permise par la fiche, à son tour, une arme de corps à
 * corps lourde ou polyvalente, et autre que la botte déjà employée (la même ne se joue pas deux fois).
 */
export function botteEnPlusJouee(p: { permises: readonly BotteEnPlus[]; choix: BotteEnPlus | null | undefined; arme: { properties: readonly string[]; isRanged: boolean }; sonTour: boolean; botteJouee: string | null }): BotteEnPlus | null {
  if (!p.choix || !p.permises.includes(p.choix) || !p.sonTour || p.arme.isRanged) return null;
  if (!p.arme.properties.some((x) => x === "heavy" || x === "versatile" || x.startsWith("versatile"))) return null;
  return p.choix === p.botteJouee ? null : p.choix;
}

/** En solo, la phrase choisit la botte en plus : « je le renverse », « pour le faire tomber » ; « je le repousse ». */
export function botteEnPlusDeLaPhrase(text: string, permises: readonly BotteEnPlus[]): BotteEnPlus | null {
  const t = text.toLowerCase();
  if (permises.includes("topple") && /\b(renvers(e|er|ant|es|ez)|(faire|fais|fait) tomber|jet(er|te|tes) à terre)\b/.test(t)) return "topple";
  if (permises.includes("push") && /\b(re)?pouss(e|er|ant|es|ez)\b/.test(t)) return "push";
  return null;
}
