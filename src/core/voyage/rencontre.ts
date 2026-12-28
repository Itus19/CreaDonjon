import { SeededRng } from "../dice/rng";
import { encounterBudget, generateRandomEncounter, type EncounterBudgetBand, type EncounterBudgetRow } from "../rules/encounter";
import { choisirLeGroupe } from "../nature/betesAlterees";
import type { NiveauDEmpreinte } from "../nature/teintes";
import { deriveSeed } from "../worldgen/seed";
import type { RoadDanger } from "./imprevus";
import { TERRAIN_RULES, type TravelTerrain } from "./terrain";

/**
 * V3.2-227 (ADR 0139) — Qui surgit dans une rencontre hostile de la route :
 * des créatures du SRD 5.2.1, en nombre choisi par le budget de rencontre
 * du ruleset, à la distance du SRD.
 *
 * V4-78 : les bêtes sont celles de la contrée (`nature/betes.ts`), au lieu
 * d'une liste par terrain. Les clés sont celles du SRD 2024 ; les PX aussi.
 * Fonctions pures.
 */

/** Une bête du terrain, des brigands, ou (V4-240) les créatures d'une menace née de l'histoire. */
export type GenreDeRencontre = "bete" | "brigands" | "menace";

export interface Creature {
  key: string;
  xp: number;
  nom: string;
  /** V4-78 — la clé du catalogue de la nature, quand la fiche n'est qu'un modèle (un chevreuil a celle du cerf). */
  espece?: string;
  /** V4-100 — une forme altérée par la magie : ce qui la distingue, en mots. */
  alteree?: string;
  /** V4-101 — une bête des terres perdues. */
  perdue?: true;
}

const C = (key: string, xp: number, nom: string): Creature => ({ key, xp, nom });

/** Les brigands : des humanoïdes du SRD, partout pareils. */
export const BRIGANDS: readonly Creature[] = [C("bandit", 25, "Brigand"), C("scout", 100, "Guetteur"), C("tough", 100, "Brute"), C("bandit-captain", 450, "Chef de bande")];

/** Au plus tant de créatures : un combat solo reste lisible, et la base n'écrit pas une meute de trente. */
export const MAX_CREATURES = 8;

/** La difficulté tirée selon le réglage des routes : surtout faible en Paisible, jusqu'à élevée en Périlleux. */
export function difficulteTiree(danger: RoadDanger, seed: number): EncounterBudgetBand {
  const r = new SeededRng(deriveSeed(seed, "difficulte")).nextInt(100);
  if (danger === "calm") return r < 85 ? "low" : "moderate";
  if (danger === "perilous") return r < 20 ? "low" : r < 70 ? "moderate" : "high";
  return r < 60 ? "low" : r < 95 ? "moderate" : "high";
}

export interface CreatureTiree extends Creature {
  /** Le nom de l'individu : « Loup », ou « Loup 2 » quand ils sont plusieurs. */
  label: string;
}

/**
 * La composition d'une rencontre hostile. `levels` : les niveaux du groupe
 * (le personnage, et ses compagnons s'il en a). Vide si la table de budget
 * manque ou si rien ne tient dans le budget.
 */
export function compositionDeRencontre(p: {
  genre: GenreDeRencontre;
  levels: readonly number[];
  danger: RoadDanger;
  seed: number;
  table: readonly EncounterBudgetRow[] | null;
  /** V4-78 — les bêtes de la contrée (`betesDeLaRoute`) ; seul le genre `bete` les lit. */
  betes?: readonly Creature[];
  /** V4-100 — combien la magie a marqué cette terre : la part des formes altérées la suit. */
  terre?: NiveauDEmpreinte;
  /** V4-240 — les créatures de la menace, prises aux fiches du ruleset (`creaturesDeLaMenace`) ; seul le genre `menace` les lit. */
  menace?: readonly Creature[];
}): CreatureTiree[] {
  if (!p.table || p.levels.length === 0) return [];
  const band = difficulteTiree(p.danger, p.seed);
  // Un niveau hors table : pas de rencontre plutôt qu'un budget inventé.
  if (p.levels.some((l) => !p.table?.some((r) => r.level === l))) return [];
  const budget = encounterBudget(p.levels, band, p.table);
  const jouables = (p.genre === "menace" ? (p.menace ?? []) : p.genre === "brigands" ? BRIGANDS : (p.betes ?? [])).filter((c) => c.xp <= budget);
  // V4-101 : dans une terre perdue, une rencontre de bêtes sur deux est de celles qui ne vivent que là.
  const perdues = jouables.filter((c) => c.perdue);
  // V4-100 : une forme altérée, ou une bête ordinaire, parmi celles que le budget permet.
  const pool = p.genre === "bete" && perdues.length > 0 && new SeededRng(deriveSeed(p.seed, "perdue")).nextInt(2) === 0 ? perdues : p.genre === "bete" ? choisirLeGroupe(jouables.filter((c) => !c.alteree), jouables.filter((c) => c.alteree), p.terre ?? "none", new SeededRng(deriveSeed(p.seed, "alteree"))) : jouables;
  // Une bête d'une seule espèce : une meute de loups, pas un loup, un ours et un serpent ensemble.
  const rng = new SeededRng(deriveSeed(p.seed, "composition"));
  // V4-240 : une menace envoie une ou deux espèces, sinon ses morts, ses nuées et ses vases se mêleraient au hasard.
  const uneEspece = () => pool[rng.nextInt(pool.length)]!;
  const choix = pool.length === 0 || p.genre === "brigands" ? pool : p.genre === "bete" ? [uneEspece()] : [...new Set([uneEspece(), uneEspece()])];
  const tirage = generateRandomEncounter(budget, choix.map((c) => ({ entryKey: c.key, xp: c.xp })), rng);
  const out: CreatureTiree[] = [];
  for (const { entryKey, count } of tirage) {
    const c = choix.find((x) => x.key === entryKey);
    if (!c) continue;
    for (let i = 1; i <= count && out.length < MAX_CREATURES; i++) out.push({ ...c, label: count > 1 ? `${c.nom} ${i}` : c.nom });
  }
  return out;
}

/** La distance de rencontre du SRD pour ce terrain, en mètres (dés × 10 pieds). */
export function distanceDeRencontre(terrain: TravelTerrain, seed: number): number {
  const { count, faces } = TERRAIN_RULES[terrain].encounterDistance;
  const rng = new SeededRng(deriveSeed(seed, "distance"));
  let pieds = 0;
  for (let i = 0; i < count; i++) pieds += (rng.nextInt(faces) + 1) * 10;
  return Math.round(pieds * 0.3);
}
