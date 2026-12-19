import type { Ability } from "./abilities";
import { activeEffectsForSheet, type ActiveDurableEffect } from "./durableEffects";
import { materialiserModificateurs, pileSurUneValeur, resolveRollState, type BonusDie, type Modifier, type RollState } from "./sheet";

/**
 * V4-193 — ce que les effets qui durent qu'il porte donnent à une créature sans fiche de personnage (un PNJ à fiche
 * allégée, un monstre) : Bénédiction (1d4 à ses attaques et sauvegardes), Bouclier de la foi (+2 à la CA), Peau
 * d'écorce (CA d'au moins 17). Les modificateurs en situation (`if`) restent à qui sait lire la situation : ils ne
 * jouent pas ici. Les dés restent des dés, lancés par le serveur à chaque jet (règle 8).
 */
export interface CeQueDonnentSesEffets {
  vide: boolean;
  attaque: { valeur: number; des: BonusDie[]; etat: RollState };
  sauvegarde: (ability: Ability) => { valeur: number; des: BonusDie[]; etat: RollState };
  ca: (base: number) => number;
  /** V4-195 (Lenteur) : une seule attaque par action Attaque (`attacks_per_action.one`) ; sa multiattaque se réduit à un coup. */
  uneSeuleAttaque: boolean;
  /** V4-195 (Lenteur) : la chance, en pourcentage, qu'un sort à composante somatique échoue (`spell_failure.somatic`). */
  echecDesSortsGestuels: number;
  /** V4-195 (Hâte) : une action en plus à chaque tour, limitée (`extra_action.limited`) ; le PNJ y porte une attaque de plus. */
  actionEnPlusLimitee: boolean;
}

const desDe = (cibles: readonly string[], mods: readonly Modifier[]): BonusDie[] =>
  mods.filter((m) => cibles.includes(m.target) && m.op === "add" && m.dice).flatMap((m) => m.dice!);

const somme = (cibles: readonly string[], mods: readonly Modifier[]): number =>
  cibles.reduce((t, c) => t + pileSurUneValeur(c, mods, 0), 0);

export function ceQueDonnentSesEffets(effets: readonly ActiveDurableEffect[], porteur: string): CeQueDonnentSesEffets {
  const mods = materialiserModificateurs(
    // V4-175 : le malus du retour d'entre les morts se lit à part, selon les jours passés (`malusDuRetourDUnPnj`).
    activeEffectsForSheet(
      effets.filter((e) => e.malusDuRetour === undefined),
      porteur,
    ).flatMap((e) => e.modifiers),
    {},
  ).filter((m) => !m.if && !m.when?.this_item);
  const attaque = ["attack", "attack.weapon"];
  const sauvegarde = (a: Ability) => ["save", `save.${a}`];
  return {
    vide: mods.length === 0,
    attaque: { valeur: somme(attaque, mods), des: desDe(attaque, mods), etat: resolveRollState(attaque, mods) },
    sauvegarde: (a) => ({ valeur: somme(sauvegarde(a), mods), des: desDe(sauvegarde(a), mods), etat: resolveRollState(sauvegarde(a), mods) }),
    ca: (base) => pileSurUneValeur("ac", mods, base),
    uneSeuleAttaque: mods.some((m) => m.target === "attacks_per_action.one"),
    echecDesSortsGestuels: Math.min(100, Math.max(0, pileSurUneValeur("spell_failure.somatic", mods, 0))),
    actionEnPlusLimitee: mods.some((m) => m.target === "extra_action.limited" && (m.value ?? 0) > 0),
  };
}
