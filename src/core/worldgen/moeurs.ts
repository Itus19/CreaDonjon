import { z } from "zod";
import { SeededRng } from "../dice/rng";
import type { PersonalityPoleKey, WorldviewPoleKey } from "../psyche/keys";
import { deriveSeed } from "./seed";

/**
 * V4-35 (specs/histoire-du-monde.md §14) — les mœurs d'une société : six
 * axes, de −1 à 1 dans la simulation, en dixièmes (−10 à 10) partout ailleurs.
 * Jamais montrées en nombres : `traitsDesMoeurs` les dit.
 *
 * Le signe de chaque axe est celui de son second bout. Cinq axes prolongent
 * un pôle de conviction des PNJ (`worldview`) : une ville et les gens qui y
 * vivent parlent la même langue.
 *
 * Module PUR.
 */
export const MORES_AXES = [
  /** Tradition (−) ou nouveauté (+). */
  "novelty",
  /** Autorité (−) ou liberté (+). */
  "freedom",
  /** Fermeture (−) ou ouverture (+) aux étrangers. */
  "openness",
  /** Le profane (−) ou la piété (+). */
  "piety",
  /** Chacun pour soi (−) ou entraide (+). */
  "mutual_aid",
  /** La paix (−) ou la force (+). */
  "warlike",
] as const;
export type MoresAxis = (typeof MORES_AXES)[number];
export const NB_AXES = MORES_AXES.length;

const zDixieme = z.number().int().min(-10).max(10);
/** Les mœurs d'une ville en dixièmes, dans l'ordre de `MORES_AXES`. */
export const zMores = z.tuple([zDixieme, zDixieme, zDixieme, zDixieme, zDixieme, zDixieme]);
export type Mores = z.infer<typeof zMores>;

/** L'intensité (0 à 1) à partir de laquelle un trait se dit, et celle où il se dit « très ». */
const SEUIL_DU_MOT = 0.25;
const SEUIL_FORT = 0.6;

type Mots = { f: string; m: string };
/** Les mots de chaque axe, du côté − puis du côté +, accordés à « ville » ou à « royaume ». */
const MOTS: Record<MoresAxis, readonly [Mots, Mots]> = {
  novelty: [{ f: "traditionaliste", m: "traditionaliste" }, { f: "novatrice", m: "novateur" }],
  freedom: [{ f: "autoritaire", m: "autoritaire" }, { f: "éprise de liberté", m: "épris de liberté" }],
  openness: [{ f: "méfiante envers les étrangers", m: "méfiant envers les étrangers" }, { f: "accueillante", m: "accueillant" }],
  piety: [{ f: "peu dévote", m: "peu dévot" }, { f: "pieuse", m: "pieux" }],
  mutual_aid: [{ f: "individualiste", m: "individualiste" }, { f: "solidaire", m: "solidaire" }],
  warlike: [{ f: "pacifique", m: "pacifique" }, { f: "belliqueuse", m: "belliqueux" }],
};

/** Les traits marqués, le plus fort d'abord (`max` au plus), et s'ils le sont très ; vide pour des mœurs mesurées. */
export function traitsDesMoeurs(mores: Mores, genre: "f" | "m" = "f", max = 3): { mot: string; fort: boolean }[] {
  return MORES_AXES.map((axe, a) => ({ axe, v: mores[a] / 10, a }))
    .filter((x) => Math.abs(x.v) >= SEUIL_DU_MOT)
    .sort((x, y) => Math.abs(y.v) - Math.abs(x.v) || x.a - y.a)
    .slice(0, max)
    .map(({ axe, v }) => {
      const fort = Math.abs(v) >= SEUIL_FORT;
      return { mot: `${fort ? "très " : ""}${MOTS[axe][v > 0 ? 1 : 0][genre]}`, fort };
    });
}

/** « pieuse, solidaire et méfiante envers les étrangers » ; `null` pour des mœurs mesurées. */
export function phraseDesMoeurs(mores: Mores, genre: "f" | "m" = "f", max = 3): string | null {
  const mots = traitsDesMoeurs(mores, genre, max).map((t) => t.mot);
  if (mots.length === 0) return null;
  return mots.length === 1 ? mots[0] : `${mots.slice(0, -1).join(", ")} et ${mots[mots.length - 1]}`;
}

/** Deux tirages moyennés, de −1 à 1 : la plupart des écarts sont petits, quelques-uns tranchés. */
function ecartPersonnel(rng: SeededRng): number {
  return (rng.nextInt(2_001) + rng.nextInt(2_001)) / 2_000 - 1;
}

/** Un pôle tiré ne dépasse pas 60 (`psyche/random.ts`) : les extrêmes viennent du jeu. */
const POLE_MAX = 60;
/** Ce que la ville pèse sur une conviction, et l'écart que chacun garde : un conformiste dans une ville ouverte existe. */
const POIDS_DE_LA_VILLE = 45;
const ECART_DE_CHACUN = 60;

const CONVICTIONS: ReadonlyArray<readonly [WorldviewPoleKey, MoresAxis, 1 | -1]> = [
  ["tradition_progress", "novelty", 1],
  ["order_freedom", "freedom", 1],
  ["sacred_profane", "piety", -1],
  ["individual_collective", "mutual_aid", 1],
  ["peace_force", "warlike", 1],
];

const borner = (v: number, max: number) => Math.min(max, Math.max(-max, Math.round(v))) || 0;

/** Les convictions d'une personne de la ville, tirées à graine fixe autour des mœurs, avec son écart à elle. */
export function convictionsDansLaVille(mores: Mores, graine: number): Partial<Record<WorldviewPoleKey, number>> {
  const rng = new SeededRng(deriveSeed(graine, "moeurs:convictions"));
  return Object.fromEntries(
    CONVICTIONS.map(([pole, axe, signe]) => [pole, borner((signe * POIDS_DE_LA_VILLE * mores[MORES_AXES.indexOf(axe)]) / 10 + ECART_DE_CHACUN * ecartPersonnel(rng), POLE_MAX)]),
  );
}

/** Ce que les mœurs déplacent du tempérament : l'ouverture rend curieux, l'entraide altruiste, l'autorité autoritaire. */
const TEMPERAMENT: ReadonlyArray<readonly [PersonalityPoleKey, MoresAxis, number]> = [
  ["curiosity_caution", "openness", 25],
  ["altruism_selfishness", "mutual_aid", 25],
  ["authority_independence", "freedom", -20],
];

/** Les pôles de tempérament déjà tirés d'une personne, déplacés par les mœurs de sa ville. Le tirage d'origine ne change pas. */
export function temperamentDansLaVille(poles: Readonly<Record<string, number>>, mores: Mores): Record<string, number> {
  const out = { ...poles };
  for (const [pole, axe, poids] of TEMPERAMENT) out[pole] = borner((out[pole] ?? 0) + (poids * mores[MORES_AXES.indexOf(axe)]) / 10, POLE_MAX);
  return out;
}

/** Ce que l'ouverture de la ville pèse sur le premier abord, et l'écart de chacun (l'axe amitié, −100 à 100). */
const POIDS_DE_L_ACCUEIL = 40;
const ECART_DE_L_ACCUEIL = 30;

/** À partir de là, ce qu'une personne pense de quelqu'un ne doit plus rien aux mœurs de sa ville : le seuil d'une amitié ou d'une hostilité franche. */
const LIEN_FAIT = 34;

/**
 * L'axe amitié d'une personne de la ville envers quelqu'un : ce qu'elle en
 * pense (`connue`, 0 quand elle ne le connaît pas), plus son premier abord,
 * qui s'efface à mesure qu'un vrai lien se fait. `null` quand rien n'est
 * connu et que la ville n'a pas de mœurs.
 */
export function amitieDansLaVille(connue: number | null, mores: Mores | undefined, personne: string): number | null {
  const abord = premierAbord(mores, personne);
  if (abord === null) return connue;
  const lien = connue ?? 0;
  return borner(lien + abord * Math.max(0, 1 - Math.abs(lien) / LIEN_FAIT), 100);
}

/**
 * Le premier abord d'une personne de la ville envers quelqu'un qu'elle ne
 * connaît pas, sur l'axe amitié. Une ville aux mœurs mesurées ne donne
 * jamais à elle seule une attitude Amicale ou Hostile (seuil 34) ; une ville
 * très fermée, souvent. Calculé, jamais stocké (règle 16) ; `null` sans mœurs.
 */
export function premierAbord(mores: Mores | undefined, personne: string): number | null {
  if (mores === undefined) return null;
  const rng = new SeededRng(deriveSeed(0, "moeurs:accueil", personne));
  return borner((POIDS_DE_L_ACCUEIL * mores[MORES_AXES.indexOf("openness")]) / 10 + ECART_DE_L_ACCUEIL * ecartPersonnel(rng), 100);
}
