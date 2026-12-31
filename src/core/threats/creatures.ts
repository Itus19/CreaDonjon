import { THREAT_KINDS, type ThreatKind } from "./threats";

/**
 * V4-240 — Les créatures d'une menace (specs/intrigues.md §17.2, ADR 0104).
 *
 * Elles viennent TOUTES des fiches du ruleset de la partie : on n'en choisit
 * que le type et l'indice de dangerosité, borné par l'étape. Leurs chiffres
 * (points de vie, attaques, PX) restent ceux de leur fiche. Un genre dont le
 * ruleset n'a aucune fiche ne naît pas.
 *
 * Module PUR.
 */

/** Ce qu'on lit d'une fiche de monstre (`listMonstersForRuleset`). */
export interface FicheDeMonstre {
  key: string;
  name: string;
  challengeRating: number;
  xp: number;
  /** Le type écrit sur la fiche, en anglais (import du SRD) ou en français (saisie à la main), sous-type compris. */
  type: string;
  intelligence?: number;
}

export type TypeDeMenace = "undead" | "monstrosity" | "dragon" | "giant" | "fiend" | "construct" | "swarm" | "ooze";

/** Les mots qui disent un type sur une fiche, dans les deux langues, sans accents. */
const MOTS: Record<TypeDeMenace, readonly string[]> = {
  undead: ["undead", "mort-vivant", "mort vivant", "morts-vivants"],
  monstrosity: ["monstrosity", "monstruosite", "creature monstrueuse"],
  dragon: ["dragon"],
  giant: ["giant", "geant"],
  fiend: ["fiend", "fielon"],
  construct: ["construct", "artificiel", "creature artificielle"],
  swarm: ["swarm", "nuee"],
  ooze: ["ooze", "vase"],
};

const TYPES: Record<ThreatKind, readonly TypeDeMenace[]> = {
  risen_dead: ["undead"],
  lair: ["monstrosity", "dragon", "giant"],
  spreading_cult: ["fiend"],
  cursed_place: ["undead", "construct"],
  blight: ["swarm", "ooze"],
};

/** Les adeptes d'un culte sont des humanoïdes parmi d'autres : seule leur fiche le dit. */
const ADEPTE = /\bcult|\badepte\b/;
/** Une nuée qui ne vit que dans l'eau ne court pas les chemins. */
const AQUATIQUE = /piranha/;

/** L'indice de dangerosité le plus haut qu'une étape laisse sortir (§17.2 : « borné par l'étape »). */
export const DANGER_PAR_ETAPE = [0.5, 2, 4, 6] as const;

const sansAccents = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Les fiches du ruleset que cette menace peut envoyer à cette étape, triées de la moins à la plus dangereuse. */
export function creaturesDeLaMenace<F extends FicheDeMonstre>(kind: ThreatKind, stage: number, fiches: readonly F[]): F[] {
  const plafond = DANGER_PAR_ETAPE[Math.min(Math.max(stage, 0), DANGER_PAR_ETAPE.length - 1)]!;
  return fichesDesTypes(TYPES[kind], plafond, fiches, kind === "spreading_cult");
}

/** Les fiches du ruleset de ces types, jusqu'à cet indice, triées de la moins à la plus dangereuse ; `adeptes` : ceux d'un culte aussi. */
export function fichesDesTypes<F extends FicheDeMonstre>(types: readonly TypeDeMenace[], plafond: number, fiches: readonly F[], adeptes = false): F[] {
  const mots = types.flatMap((t) => MOTS[t]);
  return fiches
    .filter((f) => f.xp > 0 && f.challengeRating <= plafond && !AQUATIQUE.test(f.key))
    .filter((f) => {
      const type = sansAccents(f.type);
      return mots.some((m) => type.includes(m)) || (adeptes && (ADEPTE.test(f.key) || ADEPTE.test(sansAccents(f.name))));
    })
    .sort((a, b) => a.challengeRating - b.challengeRating || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

/** Les genres dont le ruleset a de quoi peupler la première étape, donc toutes les suivantes. */
export function genresPossibles(fiches: readonly FicheDeMonstre[]): Set<ThreatKind> {
  return new Set(THREAT_KINDS.filter((k) => creaturesDeLaMenace(k, 0, fiches).length > 0));
}
