import { SeededRng } from "../dice/rng";
import { encounterBudget, generateRandomEncounter, type EncounterBudgetBand, type EncounterBudgetRow } from "../rules/encounter";
import { deriveSeed } from "../worldgen/seed";
import type { RoadDanger } from "./imprevus";
import { TERRAIN_RULES, type TravelTerrain } from "./terrain";

/**
 * V3.2-227 (ADR 0139) — Qui surgit dans une rencontre hostile de la route :
 * des créatures du SRD 5.2.1 qui vivent dans ce terrain, en nombre choisi
 * par le budget de rencontre du ruleset, à la distance du SRD.
 *
 * Le SRD ne donne pas d'habitat à ses créatures : la table `FAUNE` est du
 * contenu maison, à faire relire par l'auteur. Les clés sont celles du SRD
 * 2024 ; les PX aussi (`source_raw.xp`). Fonctions pures.
 */

/** Une bête du terrain, des brigands, ou (V4-240) les créatures d'une menace née de l'histoire. */
export type GenreDeRencontre = "bete" | "brigands" | "menace";

export interface Creature {
  key: string;
  xp: number;
  nom: string;
}

const C = (key: string, xp: number, nom: string): Creature => ({ key, xp, nom });

const LOUP = C("wolf", 50, "Loup");
const LOUP_SANGUINAIRE = C("dire-wolf", 200, "Loup sanguinaire");
const SANGLIER = C("boar", 50, "Sanglier");
const GOBELIN = C("goblin-warrior", 50, "Gobelin");
const HOBGOBELIN = C("hobgoblin-warrior", 100, "Hobgobelin");
const GOBELOURS = C("bugbear-warrior", 200, "Gobelours");
const OGRE = C("ogre", 450, "Ogre");
const HARPIE = C("harpy", 200, "Harpie");
const GRIFFON = C("griffon", 450, "Griffon");
const STIRGE = C("stirge", 25, "Stirge");
const SERPENT = C("giant-poisonous-snake", 50, "Serpent venimeux géant");
const GRENOUILLE = C("giant-frog", 50, "Grenouille géante");
const CROCODILE = C("crocodile", 100, "Crocodile");
const HYENE = C("hyena", 10, "Hyène");
const CHACAL = C("jackal", 10, "Chacal");
const GNOLL = C("gnoll", 100, "Gnoll");

export const FAUNE: Record<TravelTerrain, readonly Creature[]> = {
  forest: [LOUP, LOUP_SANGUINAIRE, C("brown-bear", 200, "Ours brun"), C("black-bear", 100, "Ours noir"), SANGLIER, C("giant-spider", 200, "Araignée géante"), C("panther", 50, "Panthère"), C("worg", 100, "Worg"), GOBELIN, HOBGOBELIN, GOBELOURS, C("owlbear", 700, "Ours-hibou"), C("giant-badger", 50, "Blaireau géant"), STIRGE],
  grassland: [LOUP, SANGLIER, C("lion", 200, "Lion"), HYENE, CHACAL, C("giant-hyena", 200, "Hyène géante"), GNOLL, C("ankheg", 450, "Ankheg"), GOBELIN, OGRE],
  hill: [LOUP, LOUP_SANGUINAIRE, SANGLIER, C("giant-goat", 100, "Chèvre géante"), GOBELIN, HOBGOBELIN, GOBELOURS, OGRE, HARPIE, GRIFFON],
  mountain: [C("giant-goat", 100, "Chèvre géante"), HARPIE, GRIFFON, C("manticore", 700, "Manticore"), OGRE, LOUP_SANGUINAIRE, C("basilisk", 700, "Basilic")],
  swamp: [CROCODILE, GRENOUILLE, SERPENT, C("constrictor-snake", 50, "Serpent constricteur"), C("swarm-of-insects", 100, "Nuée d'insectes"), STIRGE, C("will-o-wisp", 450, "Feu follet"), C("ghoul", 200, "Goule"), C("zombie", 50, "Zombi")],
  arctic: [LOUP, C("winter-wolf", 700, "Loup arctique"), C("polar-bear", 450, "Ours polaire"), C("ice-mephit", 100, "Méphite de glace")],
  desert: [CHACAL, HYENE, C("giant-scorpion", 700, "Scorpion géant"), C("giant-vulture", 200, "Vautour géant"), GNOLL, SERPENT],
  coastal: [CROCODILE, GRENOUILLE, HARPIE, STIRGE, SERPENT],
};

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
  terrain: TravelTerrain;
  levels: readonly number[];
  danger: RoadDanger;
  seed: number;
  table: readonly EncounterBudgetRow[] | null;
  /** V4-240 — les créatures de la menace, prises aux fiches du ruleset (`creaturesDeLaMenace`) ; seul le genre `menace` les lit. */
  menace?: readonly Creature[];
}): CreatureTiree[] {
  if (!p.table || p.levels.length === 0) return [];
  const band = difficulteTiree(p.danger, p.seed);
  // Un niveau hors table : pas de rencontre plutôt qu'un budget inventé.
  if (p.levels.some((l) => !p.table?.some((r) => r.level === l))) return [];
  const budget = encounterBudget(p.levels, band, p.table);
  const pool = (p.genre === "menace" ? (p.menace ?? []) : p.genre === "brigands" ? BRIGANDS : FAUNE[p.terrain]).filter((c) => c.xp <= budget);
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
