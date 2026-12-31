import { z } from "zod";
import { zParler } from "./parlers";

/**
 * V4-41 (specs/histoire-du-monde.md §22) — ce que la longévité d'une espèce
 * change à un peuple : ses naissances, sa mémoire, ses règnes. L'espérance de
 * vie vient de la fiche de l'espèce (bloc `species_traits`, règle 18), jamais
 * d'une table du code : ici, rien que des fonctions d'un nombre d'années.
 *
 * Un peuple sans espèce connue vit au rythme d'une vie de `VIE_DE_REFERENCE`
 * ans, celle pour laquelle la simulation est réglée : ses nombres sont ceux
 * d'avant ce ticket. Module PUR.
 */
export const VIE_DE_REFERENCE = 90;

/** V4-419 — « sans âge » : le plus long que l'histoire sache porter sans s'arrêter (mesuré, `specs/histoire-du-monde.md` §22). */
export const SANS_AGE = 10_000;

/** V4-387 — la façon d'une espèce de mettre au monde, que le MJ écrit sur sa fiche : des jumeaux fréquents, une saison des naissances, des portées. Vide par défaut. */
export const FACONS_DE_NAITRE = ["twins", "season", "litter"] as const;
export type FaconDeNaitre = (typeof FACONS_DE_NAITRE)[number];

/** L'espèce d'un peuple, telle que le monde la garde : la partie ne relit pas le ruleset pour vivre ses siècles. */
export const zEspeceDePeuple = z.object({
  /** La clé de la fiche de règle (`elf`). */
  key: z.string().trim().min(1).max(120),
  name: z.string().trim().min(1).max(120),
  lifespan: z.number().int().min(20).max(20_000),
  adult: z.number().int().min(1).max(5_000),
  births: z.enum(FACONS_DE_NAITRE).optional(),
  /** V4-420 : la langue que son jeu de règles lui donne, quand ce n'est pas une langue du SRD. */
  language: zParler.optional(),
});
export type EspeceDePeuple = z.infer<typeof zEspeceDePeuple>;

/** Les espèces connues d'un monde, par peuple. */
export function especesDuMonde(world: { cultures: ReadonlyArray<{ id: string; species?: EspeceDePeuple }> }): Map<string, EspeceDePeuple> {
  return new Map(world.cultures.flatMap((c) => (c.species ? [[c.id, c.species] as const] : [])));
}

/** L'espèce du peuple de chaque État qui en a une : c'est la mesure de ses règnes. */
export function viesDesEtats(world: { cultures: ReadonlyArray<{ id: string; species?: EspeceDePeuple }>; states: ReadonlyArray<{ id: string; cultureId: string | null }> }): Map<string, EspeceDePeuple> {
  const especes = especesDuMonde(world);
  return new Map(world.states.flatMap((s) => {
    const e = s.cultureId === null ? undefined : especes.get(s.cultureId);
    return e ? [[s.id, e] as const] : [];
  }));
}

const UNITES: readonly (readonly [RegExp, number])[] = [
  [/^mill[eé]naires?/i, 1_000],
  [/^si[eè]cles?/i, 100],
  [/^centur(?:y|ies)/i, 100],
];

/**
 * L'espérance de vie dite par une fiche (« Environ 750 ans », « Jusqu'à 160
 * ans », « de 3 à 5 siècles ») : le plus grand nombre, dans son unité ;
 * `null` quand le texte n'en donne pas.
 */
export function anneesDeVie(texte: string | null | undefined): number | null {
  if (!texte) return null;
  let max: number | null = null;
  for (const m of texte.matchAll(/\d{1,3}(?:[\s\u00a0\u202f]\d{3})+|\d+/g)) {
    const suite = texte.slice((m.index ?? 0) + m[0].length).trimStart();
    // « de 3 à 5 siècles » : l'unité suit le dernier nombre, qui est aussi le plus grand.
    const facteur = UNITES.find(([u]) => u.test(suite))?.[1] ?? 1;
    const n = Number(m[0].replace(/\D/g, "")) * facteur;
    if (max === null || n > max) max = n;
  }
  return max !== null && max >= 20 && max <= 20_000 ? max : null;
}

/** L'âge adulte dit par la fiche, sinon un cinquième de la vie (18 ans pour 90). */
export function ageAdulte(vie: number, dit?: number | null): number {
  return dit ?? Math.max(1, Math.round(vie / 5));
}

/** Combien de fois plus longtemps qu'une vie de référence ; 1 sans espèce connue. */
export function facteurDeVie(espece: { lifespan: number } | null | undefined): number {
  return espece ? espece.lifespan / VIE_DE_REFERENCE : 1;
}

const borner = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Une espèce qui vit longtemps a peu d'enfants : à 750 ans de vie, un peu plus d'un cinquième des naissances humaines. */
export function rythmeDesNaissances(facteur: number): number {
  return borner(Math.pow(facteur, -0.7), 0.2, 1.2);
}

/** Un peuple oublie, pardonne et change de mœurs d'autant moins vite qu'il vit longtemps : trois à quatre fois moins à 750 ans de vie. */
export function rythmeDeLaMemoire(facteur: number): number {
  return borner(Math.pow(facteur, -0.6), 0.25, 1.2);
}

/** Le plus long règne possible : de l'âge adulte à la fin de la vie. */
export function regneMaximal(espece: EspeceDePeuple | null | undefined): number {
  return espece ? Math.max(1, espece.lifespan - espece.adult) : VIE_DE_REFERENCE - ageAdulte(VIE_DE_REFERENCE);
}

/** On garde le souvenir de ce que l'on a vu à partir de cet âge. */
export const AGE_DU_SOUVENIR = 8;

/** Une personne née en `naissance` a-t-elle pu voir de ses yeux un fait de l'année `annee` ? */
export function aPuVoir(naissance: number, annee: number, aujourdhui: number): boolean {
  return annee >= naissance + AGE_DU_SOUVENIR && annee <= aujourdhui;
}

/**
 * L'espèce proposée pour chaque peuple d'une carte : celle dont le nom, ou la
 * clé, se lit dans le nom de sa langue (les bases d'Azgaar : « Elven »,
 * « Dwarven ») ; rien sinon, et le peuple vit une vie de référence.
 */
const PARENTES: readonly (readonly [RegExp, string])[] = [
  [/elv|elf|drow/i, "elf"],
  [/dwar[fv]/i, "dwarf"],
  [/gnom/i, "gnome"],
  [/halfling|hobbit/i, "halfling"],
  [/\borc|half-orc/i, "orc"],
  [/giant|goliath/i, "goliath"],
  [/dracon|dragon/i, "dragonborn"],
];

export function cleDEspeceDeLaLangue(nomDeBase: string | null | undefined): string | null {
  return nomDeBase ? (PARENTES.find(([motif]) => motif.test(nomDeBase))?.[1] ?? null) : null;
}
