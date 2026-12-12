/**
 * V4-151 — Verbe de la création (Barde 20) : « Lorsque vous lancez l'un de
 * ces sorts [Mot de pouvoir guérisseur, Mot de pouvoir mortel], vous pouvez
 * cibler une seconde créature qui se trouve dans un rayon de 3 m de la
 * première cible. » Module pur : le solo (la phrase) et la table (les cases
 * « Cibler ») demandent ici combien de cibles le lancer admet.
 */

export const VERBE_DE_LA_CREATION = "bard-words-of-creation";
export const MOTS_DU_VERBE: readonly string[] = ["power-word-heal", "power-word-kill"];
/** La seconde cible, à 3 m au plus de la première. */
export const PORTEE_DE_LA_SECONDE_CIBLE_M = 3;

/** Le nombre de cibles d'un mot de pouvoir : deux sous le Verbe de la création, une sinon. */
export function ciblesDuMot(p: { features: readonly string[]; spellKey: string }): number {
  return p.features.includes(VERBE_DE_LA_CREATION) && MOTS_DU_VERBE.includes(p.spellKey) ? 2 : 1;
}

/** Le Verbe de la création, lu sur les classes d'une fiche (écran de la table) : barde de niveau 20. */
export function aLeVerbeParSesClasses(classes: readonly { class: { kind: string; key?: string }; level: number }[]): boolean {
  return classes.some((c) => c.class.kind === "rule" && c.class.key === "bard" && c.level >= 20);
}

/**
 * La seconde cible est-elle assez près de la première ? `distanceM` : la
 * distance lue sur le plan, `null` sans plan ni positions — la table (ou la
 * phrase) en répond alors, le moteur ne refuse pas ce qu'il ne mesure pas.
 */
export function secondeCibleAPortee(distanceM: number | null): boolean {
  return distanceM === null || distanceM <= PORTEE_DE_LA_SECONDE_CIBLE_M;
}

/**
 * V4-151 — Mot de pouvoir guérisseur : « si la cible est À terre, elle peut
 * utiliser sa Réaction pour se relever ». L'effet `remove_condition` marqué
 * `reaction` se tranche ici : sans l'état, rien (la Réaction reste) ; avec,
 * elle se relève si sa Réaction est libre (et la dépense), sinon elle reste.
 */
export type IssueDuRelever = "rien" | "releve" | "reste";

export function releverParSaReaction(p: { aLEtat: boolean; reactionLibre: boolean }): IssueDuRelever {
  if (!p.aLEtat) return "rien";
  return p.reactionLibre ? "releve" : "reste";
}
