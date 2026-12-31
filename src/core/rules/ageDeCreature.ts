import type { CreatureEnBlocs, FicheDAssemblage } from "./assemblerCreature";
import { niveauDe } from "./pratique";
import { estSansAge } from "./vieillir";
import { SANS_AGE } from "../worldgen/longevite";

/**
 * V5-46 (`specs/regles-sans-classes.md` §9) — les créatures apprennent aussi :
 * leurs années leur donnent des heures, et des heures des niveaux, par la règle
 * de tous (`pratique.ts`). Le bloc du ruleset vaut pour l'âge adulte de son
 * espèce ; au-delà, chaque niveau gagné la rend plus sûre, plus dure, et son
 * souffle plus fort. Module PUR.
 *
 * L'âge est une pièce de l'assemblage (`adult-red-dragon--age-800`) : elle se
 * refait à chaque lecture, comme les autres.
 */

/** Ce qu'une créature passe chaque année à vivre de ce qu'elle sait faire : chasser, garder, combattre *(à régler)*. */
const HEURES_PAR_AN = 300;
/** Passé cette part de sa vie, le corps rend ce qu'il apprend (la vieillesse, §4) : le compte s'arrête. */
const FIN_DE_L_APPRENTISSAGE = 0.7;
/** Ce que vaut un niveau de plus *(à régler)* : à la frappe et au DD un point, à la solidité et au souffle 15 %. */
const PAR_NIVEAU = { solidite: 0.15, souffle: 0.15, degats: 0.5 };
/** Les crans de facteur de puissance d'un niveau : ils sont plus serrés en haut de l'échelle. */
const CRANS_PAR_NIVEAU = (fp: number): number => (fp < 5 ? 1 : 1.5);
const NIVEAUX_AU_PLUS = 8;

/** L'âge que dit le bloc, et la longévité, par type de créature *(à régler)*. Un type absent ne vieillit pas à sa façon : gens, nuées, vases et machines. */
const VIES: Readonly<Record<string, readonly [adulte: number, vie: number]>> = {
  beast: [5, 25], monstrosity: [8, 60], plant: [30, 600], giant: [60, 400], aberration: [50, 500], fey: [100, 1500], dragon: [300, 2500],
  elemental: [200, SANS_AGE], fiend: [200, SANS_AGE], celestial: [200, SANS_AGE], undead: [100, SANS_AGE],
};
const EN_FRANCAIS: readonly (readonly [RegExp, string])[] = [[/b[êe]te/, "beast"], [/monstruos/, "monstrosity"], [/plante/, "plant"], [/g[ée]ant/, "giant"], [/f[ée]e/, "fey"], [/[ée]l[ée]mentaire/, "elemental"], [/fi[ée]lon/, "fiend"], [/c[ée]leste/, "celestial"], [/mort[- ]vivant/, "undead"]];
/** Un dragon dit son âge dans le nom de sa fiche ; le SRD en donne les bornes. */
const AGES_DES_DRAGONS: readonly (readonly [RegExp, number])[] = [[/wyrmling|dragonnet/i, 3], [/young|jeune/i, 50], [/ancient|ancien/i, 1000]];

/** L'âge du bloc et la longévité de cette créature ; `null` : ses années ne changent rien. */
export function vieDeCreature(cle: string, type: string): { adulte: number; vie: number } | null {
  const t = type.toLowerCase();
  if (/swarm|nu[ée]e/.test(t)) return null;
  const genre = Object.keys(VIES).find((k) => t.includes(k)) ?? EN_FRANCAIS.find(([mot]) => mot.test(t))?.[1];
  if (!genre) return null;
  const [adulte, vie] = VIES[genre]!;
  return { adulte: genre === "dragon" ? (AGES_DES_DRAGONS.find(([mot]) => mot.test(cle))?.[1] ?? adulte) : adulte, vie };
}

/** Les niveaux que ces années ont donnés au-delà du bloc ; jamais moins que lui. */
export function niveauxDeLAge(ans: number, v: { adulte: number; vie: number }): number {
  const utiles = estSansAge(v.vie) ? ans : Math.min(ans, Math.max(v.adulte, v.vie * FIN_DE_L_APPRENTISSAGE));
  return Math.min(NIVEAUX_AU_PLUS, Math.max(0, niveauDe(utiles * HEURES_PAR_AN) - niveauDe(v.adulte * HEURES_PAR_AN)));
}

const AGE = /^age-(\d{1,5})$/;
export const cleDAge = (ans: number): string => `age-${Math.max(1, Math.floor(ans))}`;
export const estUnAge = (cle: string): boolean => AGE.test(cle);

/** L'âge, en pièce d'assemblage : ce que la clé `age-800` change à cette base ; `null` pour une autre clé, ou une créature que ses années ne changent pas. */
export function pieceDAge(cle: string, cleDeLaBase: string, base: CreatureEnBlocs): FicheDAssemblage | null {
  const ans = Number(AGE.exec(cle)?.[1] ?? 0);
  const v = ans > 0 ? vieDeCreature(cleDeLaBase, base.bloc.creature_type) : null;
  const n = v ? niveauxDeLAge(ans, v) : 0;
  if (n === 0) return null;
  return {
    key: cle, name: `${ans} ans`, kind: "template", epithet: { m: "chargé d'ans", f: "chargée d'ans" }, weight: 1, groups: ["age"],
    challenge_steps: Math.max(1, Math.round(n * CRANS_PAR_NIVEAU(base.bloc.challenge_rating))),
    hit_points: { mult: 1 + n * PAR_NIVEAU.solidite }, attack: n, save_dc: n, saves: n, damage: Math.ceil(n * PAR_NIVEAU.degats), save_damage: 1 + n * PAR_NIVEAU.souffle,
    vue: "Elle a l'âge des histoires qu'on raconte sur elle.",
    traits: [{ id: "grand_age", name: "Grand âge", description: `Elle a vécu environ ${ans} ans, et tout ce temps lui a servi : ${n === 1 ? "un niveau" : `${n} niveaux`} de plus que les siens dans tout ce qu'elle fait.` }],
  };
}
