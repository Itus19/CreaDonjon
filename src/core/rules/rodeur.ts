import type { TurnBudget } from "./turnBudget";

/**
 * V4-173 — le rôdeur et le Chasseur (SRD 5.2.1), en fonctions PURES. Le
 * serveur lit les lignes du combat, le plan et les effets ; ici, seulement ce
 * que les règles décident.
 *
 * Ce qui n'est pas ici se joue par les fiches (`data/srd/*-2024.json`) : Ennemi
 * juré (lancers gratuits lus dans la colonne de la classe), Chasseur précis
 * (l'Avantage contre la proie, `target_bears_effect`), Tueur implacable (le d10
 * de la Marque, `has_feature` figé par la fiche), Pourfendeur de colosses (la
 * fenêtre des dégâts, `target_wounded`), Voile de la nature, Infatigable.
 */

/** La Marque du chasseur : l'effet posé sur la proie, et celui que porte le chasseur. */
export const MARQUE_DU_CHASSEUR = "hunters-mark";
export const CHASSEUR_DE_LA_MARQUE = "hunters-mark-hunter";

/** Les options du Chasseur, telles que `has_feature` les lit (`choice:<règle>.<choix>=<option>`). */
export const POURFENDEUR_DE_COLOSSES = "choice:hunter-hunters-prey.option=colossus-slayer";
export const BRISEUR_DE_HORDES = "choice:hunter-hunters-prey.option=horde-breaker";
export const ECHAPPER_A_LA_HORDE = "choice:hunter-defensive-tactics.option=escape-the-horde";
export const DEFENSE_MULTIATTAQUE = "choice:hunter-defensive-tactics.option=multiattack-defense";
export const PROIE_SUPERIEURE = "hunter-superior-hunters-prey";
export const CHASSEUR_IMPLACABLE = "ranger-relentless-hunter";
export const SAVOIR_DU_CHASSEUR = "hunter-hunters-lore";

/** « À 1,5 m » se mesure avec une tolérance d'arrondi des positions du plan. */
const UN_METRE_CINQUANTE = 1.5 + 0.01;

/**
 * Briseur de hordes (Chasseur 3) : « une fois par tour, quand vous faites une
 * attaque avec une arme, vous pouvez faire une autre attaque avec la même arme
 * contre une autre créature située à 1,5 m de la cible initiale ». L'attaque en
 * plus ne coûte rien au compte du tour. `distanceM` : de la cible initiale à la
 * nouvelle ; `null` (pas de plan), on ne refuse pas. « Que vous n'avez pas
 * attaquée ce tour » : seule la cible initiale est connue du compte.
 */
export function briseurDeHordesPermis(p: { aLOption: boolean; budget: TurnBudget; cible: string; distanceM: number | null }): boolean {
  if (!p.aLOption || p.budget.hordeBreaker === true) return false;
  const initiale = p.budget.derniereCible;
  if (initiale === undefined || initiale === p.cible) return false;
  return p.distanceM === null || p.distanceM <= UN_METRE_CINQUANTE;
}

/** L'attaque de Briseur de hordes est faite : rien n'est dépensé, la fois du tour l'est. */
export function depenserBriseurDeHordes(budget: TurnBudget, cible: string): TurnBudget {
  return { ...budget, hordeBreaker: true, derniereCible: cible };
}

/**
 * Défense contre les attaques multiples (Chasseur 7) : « quand une créature
 * vous touche avec une attaque, elle a le Désavantage à ses autres jets
 * d'attaque contre vous pendant ce tour ». Une marque dans les états du
 * rôdeur, `defense_multi:<assaillant>:<round>`, lue par `advantageFromMarkers`,
 * qui tombe à la fin du tour de l'assaillant.
 */
const DEFENSE_MULTI = /^defense_multi:([^:]+):(\d+)$/;

export function marqueDefenseMultiattaque(assaillant: string, round: number): string {
  return `defense_multi:${assaillant}:${round}`;
}

export function lireDefenseMultiattaque(etat: string): { assaillant: string; round: number } | null {
  const m = DEFENSE_MULTI.exec(etat);
  return m ? { assaillant: m[1]!, round: Number(m[2]) } : null;
}

/** La marque à poser sur le rôdeur touché par `assaillant`, ou `null` (pas l'option, raté, déjà posée). */
export function poserDefenseMultiattaque(p: { aLOption: boolean; touche: boolean; assaillant: string; round: number; etatsDuRodeur: readonly string[] }): string | null {
  if (!p.aLOption || !p.touche) return null;
  const marque = marqueDefenseMultiattaque(p.assaillant, p.round);
  return p.etatsDuRodeur.includes(marque) ? null : marque;
}

/** Le rôdeur a-t-il cette marque contre cet assaillant ? Ses autres attaques contre lui ont le Désavantage. */
export function desavantageDeDefenseMultiattaque(etatsDeLaCible: readonly string[], assaillant: string): string | undefined {
  return etatsDeLaCible.find((e) => lireDefenseMultiattaque(e)?.assaillant === assaillant);
}

/** Les marques de Défense contre les attaques multiples qui tombent : celles de l'assaillant dont le tour finit. */
export function defensesMultiattaqueEteintes(etats: readonly string[], assaillantQuiFinit: string | null): string[] {
  if (assaillantQuiFinit === null) return [];
  return etats.filter((e) => lireDefenseMultiattaque(e)?.assaillant === assaillantQuiFinit);
}

/**
 * Proie du chasseur supérieure (Chasseur 11) : « une fois par tour, quand vous
 * infligez des dégâts à une créature marquée par votre Marque du chasseur, vous
 * pouvez aussi infliger les dégâts en plus du sort à une autre créature que vous
 * voyez, à 9 m ou moins de la première ». La créature nommée si elle convient ;
 * sinon, choisie par le moteur : la plus proche de la proie, la plus blessée à
 * égalité. `null` : personne (ou déjà fait ce tour).
 */
export interface CandidatDeLaProie {
  id: string;
  /** De la proie à cette créature ; `null` : inconnu (sans plan), la créature reste permise. */
  distanceM: number | null;
  /** Le rôdeur la voit (ni Invisible ni Cachée pour lui). */
  vue: boolean;
  /** Une créature hostile au rôdeur ; le moteur ne choisit jamais un allié de lui-même. */
  hostile: boolean;
  pv: number;
}

export function cibleDeLaProieSuperieure(p: { dejaCeTour: boolean; proie: string; candidats: readonly CandidatDeLaProie[]; nommee?: string | null }): string | null {
  if (p.dejaCeTour) return null;
  const permis = p.candidats.filter((c) => c.id !== p.proie && c.vue && c.pv > 0 && (c.distanceM === null || c.distanceM <= 9 + 0.01));
  if (p.nommee) {
    const nommee = permis.find((c) => c.id === p.nommee);
    if (nommee) return nommee.id;
  }
  const hostiles = permis.filter((c) => c.hostile);
  const tries = [...hostiles].sort((a, b) => (a.distanceM ?? 9) - (b.distanceM ?? 9) || a.pv - b.pv);
  return tries[0]?.id ?? null;
}

/**
 * Savoir du chasseur (Chasseur 3) : « tant qu'une créature est marquée par votre
 * Marque du chasseur, vous savez si elle a des Immunités, des Résistances ou des
 * Vulnérabilités, et lesquelles ». La phrase que le rôdeur lit ; `null` : rien à dire.
 */
export function savoirDuChasseur(defenses: { resist: readonly string[]; vulnerable: readonly string[]; immune: readonly string[]; etats?: readonly string[] }, libelle: (type: string) => string = (t) => t): string {
  const parts = [
    defenses.immune.length > 0 ? `immunisé : ${defenses.immune.map(libelle).join(", ")}` : null,
    defenses.resist.length > 0 ? `résiste : ${defenses.resist.map(libelle).join(", ")}` : null,
    defenses.vulnerable.length > 0 ? `vulnérable : ${defenses.vulnerable.map(libelle).join(", ")}` : null,
    (defenses.etats ?? []).length > 0 ? `insensible aux états : ${(defenses.etats ?? []).join(", ")}` : null,
  ].filter((x): x is string => x !== null);
  return parts.length > 0 ? parts.join(" · ") : "aucune immunité, résistance ni vulnérabilité";
}

/**
 * Chasseur implacable (Rôdeur 13) : « subir des dégâts ne peut pas rompre votre
 * Concentration sur la Marque du chasseur ». Le jet de Constitution n'a pas lieu.
 */
export function concentrationTenueSousLesCoups(p: { sortTenu: string | null; protegees: readonly string[] }): boolean {
  return p.sortTenu !== null && p.protegees.includes(p.sortTenu);
}
