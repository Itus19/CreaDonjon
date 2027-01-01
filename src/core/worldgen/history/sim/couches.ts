import { SeededRng } from "../../../dice/rng";
import { deriveSeed } from "../../seed";

/**
 * V3.2-186 (ADR 0137) — Les couches du pas annuel, dans l'ordre où elles
 * passent chaque année (specs/histoire-du-monde.md §5). Les couches à venir
 * (climat, récoltes, catastrophes, population, économie, politique)
 * s'inséreront à leur place dans cette liste.
 */
export const COUCHES = ["climat", "terres", "catastrophes", "recoltes", "population", "nature", "economie", "routes", "bandes", "monnaie", "edits", "vice", "politique", "regnes", "guerres", "religions", "moeurs", "puissances", "reponses", "violences", "servitude", "societe", "courants", "langues", "recettes", "convergence"] as const;
export type Couche = (typeof COUCHES)[number];

/** Un tirage uniforme dans [0, 1). */
export function uniform(rng: SeededRng): number {
  return rng.nextInt(1_000_000) / 1_000_000;
}

/** Un tirage à peu près normal (moyenne 0, écart type 1) : somme de quatre uniformes, recentrée. */
export function gauss(rng: SeededRng): number {
  return (uniform(rng) + uniform(rng) + uniform(rng) + uniform(rng) - 2) * Math.sqrt(3);
}

/**
 * Le générateur d'une couche pour une année : une graine par couche et par
 * année. Retirer ou ajouter une couche ne décale aucun tirage des autres
 * (spec §3, principe 4).
 */
export function rngOf(worldSeed: number, couche: Couche, year: number | "plan"): SeededRng {
  return new SeededRng(deriveSeed(worldSeed, `history:${couche}`, year));
}

/** V3.2-187 (spec §12.4) — la graine d'une couche pour une année, d'où partent les tirages par ville (`tirage`). */
export function graineDeLAnnee(worldSeed: number, couche: Couche, year: number | string): number {
  return deriveSeed(worldSeed, `history:${couche}:ville`, year);
}

/** Mélange d'un entier de 32 bits (finaliseur de murmur3) : chaque bit d'entrée touche tous ceux de sortie. */
function melange(h: number): number {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * V3.2-187 (spec §12.4) — le `n`-ième tirage de la ville d'indice `indice`
 * pour une graine d'année, dans [0, 1). Sans état ni objet : ajouter une ville,
 * ou n'en simuler qu'une (rattrapage, V3.2-201), ne décale aucun autre tirage,
 * et on ne construit pas 700 générateurs par an.
 */
export function tirage(graine: number, indice: number, n: number): number {
  let h = melange((graine ^ 0x9e3779b9) >>> 0);
  h = melange((h + Math.imul(indice + 1, 0x27d4eb2f)) >>> 0);
  h = melange((h + Math.imul(n + 1, 0x165667b1)) >>> 0);
  return h / 4294967296;
}
