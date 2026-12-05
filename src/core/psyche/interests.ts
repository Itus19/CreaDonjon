import { bandTierFor, type BandTier } from "./bands";

/**
 * V3.2-40 — Les centres d'intérêt (specs/vie-du-monde.md §10.2).
 *
 * Tout le monde a TOUS les centres d'intérêt (décision de l'auteur, 26
 * novembre), sur une jauge de −100 (dégoût) à +100 (passion), comme les
 * pôles. On ne stocke que les valeurs différentes de zéro : l'absence vaut
 * indifférence. La liste est fermée et commune ; les libellés français
 * vivent ici comme ceux des pôles (`src/i18n/fr.ts` pour les pôles, ce
 * module pour les intérêts, lus par l'écran ET par le contexte du modèle).
 *
 * Module PUR (règle 19).
 */

export const INTEREST_KEYS = [
  "music",
  "dance",
  "tales_poetry",
  "faith",
  "magic",
  "lore_history",
  "nature_hunting",
  "animals",
  "craft",
  "art",
  "trade_money",
  "gambling",
  "drink",
  "food",
  "combat_duel",
  "sport_strength",
  "politics_power",
  "intrigue_gossip",
  "travel",
  "sea",
  "family_children",
  "friendship_feasts",
  "seduction",
  "sexuality",
  "luxury_finery",
  "solitude_meditation",
  "justice_order",
  "crime",
  "death_occult",
  "novelty_inventions",
] as const;
export type InterestKey = (typeof INTEREST_KEYS)[number];

export const INTEREST_LABELS_FR: Record<InterestKey, string> = {
  music: "Musique",
  dance: "Danse",
  tales_poetry: "Contes et poésie",
  faith: "Foi",
  magic: "Magie",
  lore_history: "Savoir et histoire",
  nature_hunting: "Nature et chasse",
  animals: "Animaux",
  craft: "Artisanat",
  art: "Art",
  trade_money: "Commerce et argent",
  gambling: "Jeu et paris",
  drink: "Boisson",
  food: "Bonne chère",
  combat_duel: "Combat et duel",
  sport_strength: "Sport et épreuves de force",
  politics_power: "Politique et pouvoir",
  intrigue_gossip: "Intrigue et ragots",
  travel: "Voyages",
  sea: "Mer",
  family_children: "Famille et enfants",
  friendship_feasts: "Amitié et fêtes",
  seduction: "Séduction",
  sexuality: "Sexualité",
  luxury_finery: "Luxe et parure",
  solitude_meditation: "Solitude et méditation",
  justice_order: "Justice et ordre",
  crime: "Crime",
  death_occult: "Mort et occulte",
  novelty_inventions: "Nouveauté et inventions",
};

/**
 * Les bandes nommées d'un intérêt, de « Dégoût » à « Passion ». Des noms
 * plutôt que des adjectifs : une tournure épicène, sans accord à deviner.
 */
export const INTEREST_BAND_LABELS_FR: Record<BandTier, string> = {
  extreme_neg: "Dégoût",
  strong_neg: "Aversion",
  slight_neg: "Réticence",
  neutral: "Indifférence",
  slight_pos: "Goût",
  strong_pos: "Attrait",
  extreme_pos: "Passion",
};

export function interestBandLabel(value: number): string {
  return INTEREST_BAND_LABELS_FR[bandTierFor(value)];
}

/** Ce que le moteur a choisi quand le goût s'écarte de la norme de la ville (`facade.ts`). */
export const INTEREST_POSTURES = ["conform", "hide", "assume", "militate"] as const;
export type InterestPosture = (typeof INTEREST_POSTURES)[number];

export interface InterestEntry {
  key: InterestKey;
  /** La valeur VÉCUE, −100..100, jamais 0 (l'absence vaut indifférence). */
  value: number;
  /** La valeur MONTRÉE, quand elle diffère de la vécue (ADR 0111) ; écrite par le moteur. */
  shown?: number | null;
  /** Le choix du moteur face à la norme ; absent quand rien ne s'écarte. */
  posture?: InterestPosture | null;
}

/** La valeur que voit quelqu'un qui ne lit pas les secrets : la montrée si elle existe, sinon la vécue. */
export function shownValue(entry: Pick<InterestEntry, "value" | "shown">): number {
  return entry.shown ?? entry.value;
}

/**
 * Remplace chaque valeur vécue par la valeur montrée et retire la posture :
 * ce qui part à un lecteur qui n'est pas MJ (règle 5). Une entrée montrée à
 * zéro disparaît : l'indifférence ne se stocke pas.
 */
export function interestsAsShown(entries: readonly InterestEntry[]): InterestEntry[] {
  return entries.flatMap((e) => {
    const value = shownValue(e);
    return value === 0 ? [] : [{ key: e.key, value }];
  });
}

/** Les plus marqués d'abord (valeur absolue), à égalité dans l'ordre de la liste. */
export function sortByStrength<T extends { key: InterestKey; value: number }>(entries: readonly T[]): T[] {
  return [...entries].sort((a, b) => Math.abs(b.value) - Math.abs(a.value) || INTEREST_KEYS.indexOf(a.key) - INTEREST_KEYS.indexOf(b.key));
}

/** La fiche montre les quatre ou cinq intérêts les plus marqués ; le reste se déroule. */
export const INTERESTS_SHOWN_FIRST = 5;

/** La sexualité ne s'affiche, ne se remplit et ne part au modèle que sous trois conditions (§10.2). */
export interface IntimacyGate {
  romancesActive: boolean;
  intimateScenesAllowed: boolean;
  isAdult: boolean;
}

export function sexualityAllowed(gate: IntimacyGate): boolean {
  return gate.romancesActive && gate.intimateScenesAllowed && gate.isAdult;
}

/** Âge connu et d'au moins 18 ans : un âge inconnu ne compte pas comme adulte (prudence). */
export function isAdultAge(age: number | null | undefined): boolean {
  return typeof age === "number" && age >= 18;
}

/**
 * Ce que le modèle reçoit pour un présent (§10.2) : les trois intérêts les
 * plus forts et le dégoût le plus fort, jamais plus (le contexte d'un
 * modèle local est compté). Seuls les marqués comptent (hors bande neutre).
 * `null` quand rien n'est marqué.
 */
export function interestsText(entries: readonly { key: InterestKey; value: number }[], gate: IntimacyGate): string | null {
  const permis = entries.filter((e) => (e.key !== "sexuality" || sexualityAllowed(gate)) && bandTierFor(e.value) !== "neutral");
  const aime = sortByStrength(permis.filter((e) => e.value > 0))
    .slice(0, 3)
    .map((e) => INTEREST_LABELS_FR[e.key].toLowerCase());
  const deteste = sortByStrength(permis.filter((e) => e.value < 0))
    .slice(0, 1)
    .map((e) => INTEREST_LABELS_FR[e.key].toLowerCase());
  const parts: string[] = [];
  if (aime.length > 0) parts.push(`aime : ${aime.join(", ")}`);
  if (deteste.length > 0) parts.push(`déteste : ${deteste.join(", ")}`);
  return parts.length > 0 ? parts.join(" ; ") : null;
}

const POSTURE_TEXT: Record<InterestPosture, string> = {
  conform: "essaie de s'y conformer",
  hide: "le cache derrière une façade",
  assume: "l'assume au grand jour",
  militate: "milite contre la norme",
};

/**
 * Pour les secrets du MJ (ADR 0117) : chaque intérêt dont la valeur
 * montrée diffère de la vécue, ou qui a une posture, en une phrase.
 * « cache Sexualité (Passion), montre Dégoût ».
 */
export function hiddenInterestsText(entries: readonly InterestEntry[], gate: IntimacyGate): string | null {
  const lignes = entries
    .filter((e) => (e.key !== "sexuality" || sexualityAllowed(gate)) && (e.shown != null || e.posture))
    .map((e) => {
      const nom = `${INTEREST_LABELS_FR[e.key]} (${interestBandLabel(e.value)})`;
      if (e.shown != null) return `ressent ${nom} mais montre ${interestBandLabel(e.shown)}`;
      return `${nom} : ${POSTURE_TEXT[e.posture!]}`;
    });
  return lignes.length > 0 ? lignes.join(" ; ") : null;
}
