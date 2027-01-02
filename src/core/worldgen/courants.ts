import { z } from "zod";
import { SeededRng } from "../dice/rng";
import { deriveSeed } from "./seed";
import type { FaitsDeFoi } from "./doctrineFaits";
import type { MoresAxis } from "./moeurs";

/**
 * V4-52 (specs/histoire-du-monde.md §25) — les courants d'une religion : ce
 * qui les fait naître, ce qui les distingue, et ce qu'une ville en montre au
 * présent. Que des données et des phrases : la vie des courants dans
 * l'histoire est dans `history/sim/religions.ts`.
 *
 * Module PUR.
 */

/** V5-80 — ce qu'un lieu juge d'une foi : rien de ses rites (`simple`), ou ce qu'ils valent à ses yeux et devant sa loi (`alive`, `foiJugee.ts`). Ici, pour que la carte du monde lise la liste sans charger la règle. */
export const CRANS_DE_FOIS = ["simple", "alive"] as const;
export type CranDeFois = (typeof CRANS_DE_FOIS)[number];

/** Pourquoi un courant naît. Chaque motif vient d'un événement d'une autre couche. */
export const MOTIFS_DE_COURANT = ["guerre", "chute", "pouvoir", "peuple", "crise", "exode", "moeurs"] as const;
export type MotifDeCourant = (typeof MOTIFS_DE_COURANT)[number];

export interface EcartDef {
  /** Ce que ses fidèles font ou refusent, après « on y… ». */
  phrase: string;
  /** Où il pousse les mœurs, en ±1. */
  moeurs: Partial<Record<MoresAxis, number>>;
  /** On ne tient pas les deux. */
  oppose?: string;
  /** Les motifs qui le rendent probable. */
  motifs?: readonly MotifDeCourant[];
}

const E = <K extends string>(t: Record<K, EcartDef>) => t;

/** Les écarts possibles. L'ordre est celui des données gardées (rang) : on ajoute à la fin, on ne retire jamais. */
export const ECARTS = E({
  bare_rite: { phrase: "prie sans images ni ornements", moeurs: { mutual_aid: 0.4 }, oppose: "splendid_rite", motifs: ["crise", "exode"] },
  splendid_rite: { phrase: "honore les dieux par de grandes processions", moeurs: { piety: 0.6 }, oppose: "bare_rite", motifs: ["pouvoir"] },
  no_clergy: { phrase: "se passe de clergé : chaque foyer prie pour lui-même", moeurs: { freedom: 0.8 }, oppose: "strict_clergy", motifs: ["exode", "moeurs"] },
  strict_clergy: { phrase: "obéit en tout à son clergé", moeurs: { freedom: -0.7, piety: 0.4 }, oppose: "no_clergy", motifs: ["crise"] },
  throne_faith: { phrase: "tient qui règne pour le premier des fidèles", moeurs: { freedom: -0.7 }, oppose: "against_power", motifs: ["pouvoir", "guerre"] },
  against_power: { phrase: "refuse de jurer obéissance à un trône", moeurs: { freedom: 0.8 }, oppose: "throne_faith", motifs: ["chute", "peuple"] },
  poverty: { phrase: "condamne la richesse et partage ses biens", moeurs: { mutual_aid: 0.9 }, oppose: "blessed_wealth", motifs: ["crise", "exode"] },
  blessed_wealth: { phrase: "voit dans la prospérité un signe de faveur", moeurs: { mutual_aid: -0.7 }, oppose: "poverty", motifs: ["pouvoir", "moeurs"] },
  holy_war: { phrase: "tient la guerre pour un devoir sacré", moeurs: { warlike: 0.9, openness: -0.3 }, oppose: "no_weapons", motifs: ["guerre"] },
  no_weapons: { phrase: "refuse de porter les armes", moeurs: { warlike: -0.9 }, oppose: "holy_war", motifs: ["chute", "crise"] },
  open_doors: { phrase: "accueille quiconque veut prier", moeurs: { openness: 0.8 }, oppose: "purity", motifs: ["exode", "moeurs"] },
  purity: { phrase: "ne se mêle pas aux gens d'une autre foi", moeurs: { openness: -0.9 }, oppose: "open_doors", motifs: ["crise", "peuple"] },
  sacred_magic: { phrase: "tient la magie pour un don des dieux", moeurs: { novelty: 0.5 }, oppose: "forbidden_magic" },
  forbidden_magic: { phrase: "tient la magie pour une faute", moeurs: { novelty: -0.7 }, oppose: "sacred_magic", motifs: ["crise"] },
  own_tongue: { phrase: "prie dans la langue de son peuple", moeurs: { novelty: 0.3, openness: -0.2 }, oppose: "old_words", motifs: ["peuple"] },
  old_words: { phrase: "ne change pas un mot des prières anciennes", moeurs: { novelty: -0.8 }, oppose: "own_tongue", motifs: ["chute", "moeurs"] },
  long_fasts: { phrase: "s'impose de longs jeûnes", moeurs: { piety: 0.8 }, motifs: ["crise"] },
  wed_priests: { phrase: "marie ses prêtres et ses prêtresses", moeurs: { novelty: 0.3 }, oppose: "chaste_priests", motifs: ["moeurs"] },
  chaste_priests: { phrase: "voue son clergé à la chasteté", moeurs: { piety: 0.4, novelty: -0.2 }, oppose: "wed_priests" },
});
export type Ecart = keyof typeof ECARTS;
export const CLES_D_ECARTS = Object.keys(ECARTS) as Ecart[];
/** Au plus tant d'écarts par courant. */
export const ECARTS_MAX = 3;

/** Deux ou trois écarts, tirés selon le motif et les mœurs du lieu (`penchant` : −1 à 1 par axe) ; jamais deux qui se contredisent, ni un que sa mère a déjà. */
export function tirerLesEcarts(graine: number, motif: MotifDeCourant, penchant: (axe: MoresAxis) => number, deLaMere: readonly number[] = []): number[] {
  const rng = new SeededRng(deriveSeed(graine, "ecarts"));
  const nombre = 2 + rng.nextInt(2);
  const pris: number[] = [];
  while (pris.length < nombre) {
    const poids = CLES_D_ECARTS.map((cle, k) => {
      const e: EcartDef = ECARTS[cle];
      if (pris.includes(k) || deLaMere.includes(k) || pris.some((p) => CLES_D_ECARTS[p] === e.oppose)) return 0;
      let accord = 0;
      for (const [axe, v] of Object.entries(e.moeurs)) accord += v * penchant(axe as MoresAxis);
      return Math.max(0.1, 1 + 1.5 * accord) * (e.motifs?.includes(motif) ? 4 : 1);
    });
    const total = poids.reduce((a, b) => a + b, 0);
    let u = (rng.nextInt(1_000_000) / 1_000_000) * total;
    let k = 0;
    while (k < poids.length - 1 && (u -= poids[k]!) >= 0) k += 1;
    if (poids[k] === 0) k = poids.findIndex((p) => p > 0);
    pris.push(k);
  }
  return pris.sort((a, b) => a - b);
}

const voyelle = (nom: string) => /^[aeiouyàâäéèêëîïôöùûüh]/i.test(nom);
const deLieu = (nom: string) => (voyelle(nom) ? `d'${nom}` : `de ${nom}`);

/** Le nom d'un courant : toujours un masculin singulier (« le Rite de… »). Un nom déjà pris en cherche un autre. */
export function nommerLeCourant(motif: MotifDeCourant, ville: string, novateur: boolean, pris: ReadonlySet<string>): string {
  const l = deLieu(ville);
  const premier: Record<MotifDeCourant, string> = {
    guerre: `Rite ${l}`,
    chute: `Rite ${l}`,
    pouvoir: `Culte royal ${l}`,
    peuple: `Rite des gens ${l}`,
    crise: `Culte pénitent ${l}`,
    exode: `Chemin ${l}`,
    moeurs: `${novateur ? "Nouveau rite" : "Vieux rite"} ${l}`,
  };
  for (const nom of [premier[motif], `Rite ${l}`, `Culte ${l}`, `Nouveau culte ${l}`]) if (!pris.has(nom)) return nom;
  for (let n = 2; ; n++) if (!pris.has(`Rite ${l} (${n})`)) return `Rite ${l} (${n})`;
}

const zId = z.string().min(1).max(200);

/** Comment une ville tient un courant : le sien, admis, ou caché. */
export const STATUTS_DE_FOI = ["first", "tolerated", "hidden"] as const;
export type StatutDeFoi = (typeof STATUTS_DE_FOI)[number];

/** Ce qu'une ville pratique au présent : le nom, la famille quand c'en est un courant, la part en dixièmes, la place, les écarts. */
export const zFoiDeVille = z.object({
  id: zId,
  name: z.string().min(1).max(200),
  family: z.string().min(1).max(200).nullable(),
  share: z.number().int().min(1).max(10),
  status: z.enum(STATUTS_DE_FOI),
  ways: z.array(z.string().min(1).max(40)).max(ECARTS_MAX),
});
/** `doctrine` (V4-384) : de quoi déduire ses dieux, ses dogmes et ses rites (`doctrine.ts`) ; absente d'une ville écrite avant. Son schéma est joint dans `blocks/settlement.ts`. */
export type FoiDeVille = z.infer<typeof zFoiDeVille> & { doctrine?: FaitsDeFoi };
/** Au plus tant de courants dits par ville. */
export const FOIS_MAX = 4;

/** « on y prie… », « on n'y change pas… », « on s'y impose… » : le pronom se place devant le verbe. */
const onY = (phrase: string): string => {
  const [, ne = "", se = "", reste] = /^(ne |n')?(se |s')?(.*)$/.exec(phrase)!;
  if (se) return `on ${ne}s'y ${reste}`;
  return ne ? `on n'y ${reste}` : `on y ${reste}`;
};

/** Ses écarts en mots : « on y prie sans images ni ornements, et on y refuse… » ; vide pour une religion mère. */
export function direLesEcarts(ways: readonly string[]): string {
  const phrases = ways.flatMap((w) => (w in ECARTS ? [onY(ECARTS[w as Ecart].phrase)] : []));
  return phrases.length < 2 ? (phrases[0] ?? "") : `${phrases.slice(0, -1).join(", ")} et ${phrases[phrases.length - 1]}`;
}

/** « Rite de Hornver (Ordre du Soleil) » ; une religion mère se dit seule. */
export const direLaFoi = (f: Pick<FoiDeVille, "name" | "family">): string => (f.family === null || f.family === f.name ? f.name : `${f.name} (${f.family})`);

/** La foi d'une personne calculée : la même à chaque visite, selon les parts de sa ville ; `null` si le tirage tombe hors des courants connus. */
export function foiDeLaPersonne(graine: number, fois: readonly FoiDeVille[]): FoiDeVille | null {
  let u = deriveSeed(graine, "foi") % 10;
  for (const f of fois) if ((u -= f.share) < 0) return f;
  return null;
}
