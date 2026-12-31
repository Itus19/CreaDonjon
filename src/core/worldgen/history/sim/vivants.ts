import { z } from "zod";
import { SeededRng } from "../../../dice/rng";
import { saisonDeHautRang } from "../../filDeVie";
import type { Mal } from "../../filDeVieEtat";
import { ageAdulte, VIE_DE_REFERENCE, type EspeceDePeuple } from "../../longevite";
import { deriveSeed } from "../../seed";
import { GENERATION_DU_COMMANDEMENT, graineDuSiege, SIEGES, type GenreDeSiege } from "../../sieges";
import { titreDeCour } from "@/src/i18n/courFr";
import { AGES_DE_PRISE, vieDuTitulaire } from "../titulaires";
import type { WorldSimState } from "./etat";
import type { FaitQuiPese } from "./faits";
import { idDeFait } from "./idDeFait";
import type { MondeSim } from "./monde";

/**
 * V4-364 (spec §33.2 bis, ADR 0212) — le présent décidé. Près du personnage,
 * les personnes qui tiennent un siège ne penchent plus un tirage : elles
 * portent des envies qui montent avec leur situation et leur caractère, et
 * décident quand l'envie dépasse leur patience. Leur vie avance à la saison,
 * par le fil de vie ; c'est leur mort qui ouvre une succession.
 *
 * Une envie grandit de ce que le taux de l'histoire valait pour cette personne
 * cette année-là : la cadence du monde reste celle du banc, seul change qui
 * décide, quand et pourquoi. Un service, pas une couche. Module PUR.
 */

/** Au plus tant de personnes à la fois (choix maison). */
export const CERCLE_MAX = 60;
/** Une envie de un million déborde. */
export const DEBORDE = 1_000_000;
/**
 * Ce qu'un siège ajoute au risque de mourir, par saison : une chute de cheval,
 * une fièvre en campagne, un poison. Réglé pour que les règnes du présent
 * durent comme ceux de l'histoire (choix maison, banc court).
 */
export const RISQUE_DU_SIEGE: Readonly<Partial<Record<GenreDeSiege, number>>> = { throne: 0.013, command: 0.013 };
/** Une maison qui n'a pas de règne au journal change de tête tous les tant d'ans. */
export const GENERATION_D_UNE_MAISON = 25;
/** L'écart d'âge entre qui règne et qui héritera, avant la longévité du peuple. */
const ECART_D_UNE_GENERATION = [20, 35] as const;

export const zVivant = z.object({
  genre: z.enum(SIEGES),
  id: z.string(),
  rang: z.number().int(),
  /** Le caractère et la vie de cette personne : elle les emporte d'un siège à l'autre. */
  graine: z.number().int(),
  naissance: z.number().int(),
  sante: z.enum(["well", "ill", "hurt", "weakened"]),
  unie: z.boolean(),
  enfants: z.number().int(),
  /** Ce qui monte en elle, en millionièmes : `choix:cible`. */
  envies: z.record(z.string(), z.number().int()),
  /** V4-344 : rappelée d'entre les morts, elle meurt pour de bon cette année-là. */
  retour: z.number().int().optional(),
});
export type VivantSim = z.infer<typeof zVivant>;

/** Ce que le présent décidé doit savoir de la partie. */
export interface PresentDecide {
  /** Les États autour de qui l'on joue : le sien, ou ceux des villes proches. Leurs voisins s'y ajoutent. */
  etats: readonly string[];
  /** La graine du monde, avant celle de la partie : l'histoire a tiré ses personnes d'elle. */
  graineDuPasse: number;
  /** L'année où chaque règne en cours a commencé, d'après la frise. */
  regnants: ReadonlyMap<string, number>;
  /** Les États dont le personnage tient le trône : personne n'y décide à sa place. */
  tronesDuPersonnage: readonly string[];
  especes: ReadonlyMap<string, EspeceDePeuple>;
}

/** Ce qui se recalcule chaque année. */
export interface TravailDuPresent {
  qui: PresentDecide;
  cercle: Set<number>;
  par: Map<string, VivantSim>;
  /** Les États qui ont déjà vu une grande décision cette année. */
  grands: Set<number>;
  /** Qui dispute un trône vide cette année : le trône lui revient si la crise s'ouvre. */
  pretendants: Map<number, VivantSim>;
  /** Par État : ce qui retient ses envies de conquête, et la menace qu'il est pour les autres. */
  frein: Float64Array;
  menace: Float64Array;
}
export const travailDuPresent = (qui: PresentDecide): TravailDuPresent => ({ qui, cercle: new Set(), par: new Map(), grands: new Set(), pretendants: new Map(), frein: new Float64Array(0), menace: new Float64Array(0) });

export const cleDuVivant = (genre: GenreDeSiege, id: string): string => `${genre}:${id}`;
export const rangDuCommandement = (state: WorldSimState, e: number, year: number): number => Math.floor((year - (state.states[e]!.naissance ?? state.startYear)) / GENERATION_DU_COMMANDEMENT);
export const rangDeLaMaison = (state: WorldSimState, year: number): number => Math.floor((year - state.startYear) / GENERATION_D_UNE_MAISON);

const vit = (state: WorldSimState, e: number): boolean => state.states[e]!.founded && state.states[e]!.mort === null;
const especeDe = (state: WorldSimState, t: TravailDuPresent, e: number): EspeceDePeuple | undefined => (state.states[e]?.cultureId ? t.qui.especes.get(state.states[e]!.cultureId!) : undefined);
const vieDeLEspece = (x: EspeceDePeuple | undefined): number => x?.lifespan ?? VIE_DE_REFERENCE;
const adulteDe = (x: EspeceDePeuple | undefined): number => x?.adult ?? ageAdulte(VIE_DE_REFERENCE);

/** Les États du cercle, celui du personnage d'abord, puis leurs voisins. */
function etatsDuCercle(state: WorldSimState, monde: MondeSim, qui: PresentDecide): number[] {
  const centre = qui.etats.map((id) => state.states.findIndex((s) => s.id === id)).filter((e) => e >= 0 && vit(state, e));
  const vus = new Set(centre);
  const maitre = state.politique.maitre;
  for (let i = 0; i < maitre.length; i++) {
    if (!centre.includes(maitre[i]!) || !state.sites[i]!.founded) continue;
    for (const j of monde.voisins[i]!) if (state.sites[j]!.founded && maitre[j]! >= 0 && vit(state, maitre[j]!)) vus.add(maitre[j]!);
  }
  return [...vus];
}

/** Une personne qui entre dans le cercle : sa vie d'avant se remonte de son siège, comme sur sa page. */
function remonter(state: WorldSimState, t: TravailDuPresent, genre: "throne" | "command" | "house", id: string, rang: number, prise: number, year: number, espece: EspeceDePeuple | undefined): VivantSim {
  const graine = graineDuSiege(t.qui.graineDuPasse, genre, id, rang);
  const { naissance } = vieDuTitulaire(new SeededRng(graine), espece, prise, Math.max(prise, Math.min(year, state.presentYear)), AGES_DE_PRISE[genre]);
  const u = new SeededRng(deriveSeed(graine, "foyer"));
  const majeure = year - naissance - adulteDe(espece);
  const unie = majeure > 0 && u.nextInt(5) > 0;
  return { genre, id, rang, graine, naissance, sante: "well", unie, enfants: unie ? Math.min(4, Math.floor((majeure * VIE_DE_REFERENCE) / vieDeLEspece(espece) / 6)) : 0, envies: {} };
}

/** L'enfant qui héritera ; `null` : trop tôt, ou personne. */
function heritierDe(v: VivantSim, year: number, espece: EspeceDePeuple | undefined): VivantSim | null {
  if (v.enfants === 0) return null;
  const graine = deriveSeed(v.graine, "enfant", v.enfants);
  const [min, max] = ECART_D_UNE_GENERATION;
  const naissance = Math.min(year, v.naissance + Math.round(((min + new SeededRng(graine).nextInt(max - min + 1)) * vieDeLEspece(espece)) / VIE_DE_REFERENCE));
  return { genre: "heir", id: v.id, rang: v.rang, graine, naissance, sante: "well", unie: false, enfants: 0, envies: {} };
}

/** Au premier jour de l'année : qui est dans le cercle, qui en sort. Une personne qui en sort revient au tirage penché ; ce qu'elle a décidé reste écrit. */
export function tenirLeCercle(state: WorldSimState, monde: MondeSim, t: TravailDuPresent, year: number): void {
  const gens = new Map((state.personnes!.vivants ?? []).map((v) => [cleDuVivant(v.genre, v.id), v]));
  t.par.clear();
  t.grands.clear();
  t.pretendants.clear();
  const etats = etatsDuCercle(state, monde, t.qui);
  const garder = (genre: GenreDeSiege, id: string, naitre: () => VivantSim | null) => {
    if (t.par.size >= CERCLE_MAX) return;
    const cle = cleDuVivant(genre, id);
    const v = gens.get(cle) ?? naitre();
    if (v) t.par.set(cle, v);
  };
  for (const e of etats) {
    const s = state.states[e]!;
    if (t.qui.tronesDuPersonnage.includes(s.id)) continue;
    // Un trône passé à une autre personne hors du cercle, ou par une porte que l'on n'a pas vue : elle se remonte.
    if ((gens.get(cleDuVivant("throne", s.id))?.rang ?? s.reignOrdinal) !== s.reignOrdinal) for (const g of ["throne", "heir"] as const) gens.delete(cleDuVivant(g, s.id));
    garder("throne", s.id, () => remonter(state, t, "throne", s.id, s.reignOrdinal, Math.min(year, t.qui.regnants.get(s.id) ?? year), year, especeDe(state, t, e)));
  }
  t.cercle = new Set(etats.filter((e) => t.par.has(cleDuVivant("throne", state.states[e]!.id))));
  for (const e of etats) garder("command", state.states[e]!.id, () => {
    const rang = rangDuCommandement(state, e, year);
    return remonter(state, t, "command", state.states[e]!.id, rang, year - (((year - (state.states[e]!.naissance ?? state.startYear)) % GENERATION_DU_COMMANDEMENT) + GENERATION_DU_COMMANDEMENT) % GENERATION_DU_COMMANDEMENT, year, especeDe(state, t, e));
  });
  for (const e of t.cercle) garder("heir", state.states[e]!.id, () => heritierDe(t.par.get(cleDuVivant("throne", state.states[e]!.id))!, year, especeDe(state, t, e)));
  // Les grandes maisons : à tour de rôle, la plus grande ville de chaque État, puis la suivante.
  const villes = etats.map((e) => state.politique.maitre.flatMap((m, i) => (m === e && state.sites[i]!.founded ? [i] : [])).sort((a, b) => state.population.pop[b]! - state.population.pop[a]! || a - b));
  for (let k = 0; t.par.size < CERCLE_MAX && villes.some((l) => k < l.length); k++) {
    for (const [n, l] of villes.entries()) {
      if (k >= l.length) continue;
      const rang = rangDeLaMaison(state, year);
      garder("house", monde.siteIds[l[k]!]!, () => remonter(state, t, "house", monde.siteIds[l[k]!]!, rang, state.startYear + rang * GENERATION_D_UNE_MAISON, year, especeDe(state, t, etats[n]!)));
    }
  }
  // Un trône qui sort du cercle reprend un règne à fin tirée d'avance, à la mesure de ce qui lui reste à vivre.
  for (const v of gens.values()) {
    if (v.genre !== "throne" || t.par.get(cleDuVivant("throne", v.id)) === v) continue;
    const s = state.states.find((x) => x.id === v.id);
    if (!s || s.reignOrdinal !== v.rang || (s.reignEnd ?? year + 1) > year) continue;
    const reste = Math.max(2, 0.75 * vieDeLEspece(s.cultureId === null ? undefined : t.qui.especes.get(s.cultureId)) - (year - v.naissance));
    s.reignEnd = year + 1 + new SeededRng(deriveSeed(v.graine, "sortie")).nextInt(Math.round(reste));
  }
  state.personnes!.vivants = [...t.par.values()];
  peser(state, t);
}

/**
 * Le frein de retour : plus un État est grand, en guerre ou ruiné, moins ses
 * envies de conquête montent ; et plus il dépasse les autres, plus on a envie de
 * s'en prendre à lui. Rien de ce qui est écrit ne s'annule.
 */
function peser(state: WorldSimState, t: TravailDuPresent): void {
  const S = state.states.length;
  const villes = new Float64Array(S);
  state.politique.maitre.forEach((m, i) => void (m >= 0 && state.sites[i]!.founded && (villes[m]! += 1)));
  const vivants = state.states.filter((_, e) => vit(state, e)).length;
  const double = Math.max(1, (2 * villes.reduce((a, b) => a + b, 0)) / Math.max(1, vivants));
  t.frein = new Float64Array(S);
  t.menace = new Float64Array(S);
  for (let e = 0; e < S; e++) {
    const guerres = state.guerres.enCours.filter((w) => w.chefs.includes(e) || w.allies.some((l) => l.includes(e))).length;
    const taille = villes[e]! / double;
    t.frein[e] = Math.min(1, 1 / Math.max(taille, 1e-9)) / (1 + guerres) / ((state.economie.tresor[e] ?? 0) < 0 ? 2 : 1);
    t.menace[e] = Math.min(2, Math.max(1, taille));
  }
}

const mauxDe = (state: WorldSimState, e: number, enGuerre: boolean): Set<Mal> => {
  const capitale = state.sites.findIndex((s) => s.id === state.states[e]!.capitales.at(-1)?.[1]);
  return new Set<Mal>([
    ...(capitale >= 0 && state.recoltes.famineDebut[capitale] !== null ? ["famine" as const] : []),
    ...(capitale >= 0 && (state.catastrophes.maladeJusqua[capitale] ?? null) !== null ? ["epidemic" as const] : []),
    ...(enGuerre ? ["war" as const] : []),
  ]);
};

/** Les quatre saisons de l'année pour tout le cercle : ce qui leur arrive, et les morts. Rend les faits que le pas annuel lira. */
export function vivreLesSaisons(state: WorldSimState, t: TravailDuPresent, year: number, faitsDuJeu: readonly FaitQuiPese[]): FaitQuiPese[] {
  const faits: FaitQuiPese[] = [];
  const etatDe = new Map(state.states.map((s, e) => [s.id, e]));
  const siteDe = new Map(state.sites.map((s, i) => [s.id, i]));
  const enGuerre = new Set(state.guerres.enCours.flatMap((w) => [...w.chefs, ...w.allies.flat()]));
  const tues = new Set(faitsDuJeu.flatMap((f) => (f.genre === "mort_de_notable" && f.annee === year && f.etat && f.rang ? [`${f.rang === "souverain" ? "throne" : "heir"}:${f.etat}`] : [])));
  const maux = new Map<number, Set<Mal>>();
  for (const [cle, v] of [...t.par]) {
    const e = v.genre === "house" ? state.politique.maitre[siteDe.get(v.id) ?? -1] ?? -1 : (etatDe.get(v.id) ?? -1);
    if (e < 0) continue;
    if (!maux.has(e)) maux.set(e, mauxDe(state, e, enGuerre.has(e)));
    const espece = especeDe(state, t, e);
    const royaume = state.states[e]!.name;
    const dire = (saison: number, quoi: "wedding" | "birth" | "illness") => v.genre === "throne" && faits.push({ id: idDeFait("vie_de_cour", year, `${v.id}:${quoi}`), genre: "vie_de_cour", annee: year, saison, etat: v.id, force: 0, source: "vie_du_monde", titre: titreDeCour(quoi, royaume) });
    let morte = tues.has(cle);
    for (let k = 0; k < 4 && !morte; k++) {
      const s = year * 4 + k;
      const risque = new SeededRng(deriveSeed(v.graine, "risque", s)).nextInt(1_000_000) / 1_000_000;
      const enfants = v.enfants;
      const quoi = saisonDeHautRang(v, { graine: v.graine, age: year - v.naissance + k / 4, vie: vieDeLEspece(espece), adulte: adulteDe(espece) }, s, maux.get(e)!);
      if (quoi === "wedding" || quoi === "birth" || quoi === "illness") dire(k, quoi);
      if (quoi === "birth" && enfants === 0 && v.genre === "throne" && t.par.size < CERCLE_MAX) t.par.set(cleDuVivant("heir", v.id), { ...heritierDe(v, year, espece)!, naissance: year });
      if (quoi !== "death" && v.retour !== year && risque >= (RISQUE_DU_SIEGE[v.genre] ?? 0)) continue;
      morte = true;
      if (v.genre === "throne") faits.push({ id: idDeFait("mort_de_notable", year, `vie:${v.id}`), genre: "mort_de_notable", annee: year, saison: k, etat: v.id, force: 0, source: "vie_du_monde", rang: "souverain" });
    }
    if (!morte || v.genre === "throne") continue;
    remplacer(state, t, v, year, espece);
  }
  state.personnes!.vivants = [...t.par.values()];
  return faits;
}

/** Une personne du cercle meurt ailleurs que sur un trône : son siège passe à la suivante. */
function remplacer(state: WorldSimState, t: TravailDuPresent, v: VivantSim, year: number, espece: EspeceDePeuple | undefined): void {
  const cle = cleDuVivant(v.genre, v.id);
  if (v.genre !== "heir") return void t.par.set(cle, remonter(state, t, v.genre as "command" | "house", v.id, v.rang + 1, year, year, espece));
  const regnante = t.par.get(cleDuVivant("throne", v.id));
  if (regnante) regnante.enfants = Math.max(0, regnante.enfants - 1);
  const suivant = regnante ? heritierDe(regnante, year, espece) : null;
  if (suivant) t.par.set(cle, suivant);
  else t.par.delete(cle);
}

/** Qui attend derrière ce trône : ce que la loi de succession trouve. `null` : ce trône n'est pas dans le cercle. */
export function familleDuTrone(state: WorldSimState, t: TravailDuPresent | undefined, e: number, year: number): { heritier: boolean; mineur: boolean } | null {
  const id = state.states[e]!.id;
  const regnante = t?.par.get(cleDuVivant("throne", id));
  if (!t || !regnante) return null;
  const h = t.par.get(cleDuVivant("heir", id)) ?? heritierDe(regnante, year, especeDe(state, t, e));
  return { heritier: h !== null, mineur: h !== null && year - h.naissance < adulteDe(especeDe(state, t, e)) };
}

/** Le trône vient de changer de mains : la personne qui le disputait si la crise s'est ouverte, sinon l'héritage, sinon quelqu'un d'autre. */
export function acceder(state: WorldSimState, t: TravailDuPresent, e: number, year: number, crise: boolean): void {
  const s = state.states[e]!;
  const cle = cleDuVivant("throne", s.id);
  if (!t.par.has(cle)) return;
  const suite = (crise ? t.pretendants.get(e) : undefined) ?? t.par.get(cleDuVivant("heir", s.id));
  const neuf: VivantSim = suite ? { ...suite, genre: "throne", id: s.id, rang: s.reignOrdinal, envies: {} } : remonter(state, t, "throne", s.id, s.reignOrdinal, year, year, especeDe(state, t, e));
  t.par.set(cle, neuf);
  if (suite?.genre === "house") t.par.set(cleDuVivant("house", suite.id), remonter(state, t, "house", suite.id, suite.rang + 1, year, year, especeDe(state, t, e)));
  t.par.delete(cleDuVivant("heir", s.id));
  const heritier = heritierDe(neuf, year, especeDe(state, t, e));
  if (heritier) t.par.set(cleDuVivant("heir", s.id), heritier);
  state.personnes!.vivants = [...t.par.values()];
}

/** Où en était cette envie avant le premier jour : ce que la personne ruminait déjà. */
const auDepart = (v: VivantSim, cle: string): number => new SeededRng(deriveSeed(v.graine, "envie", cle)).nextInt(DEBORDE);

/** L'envie monte de `part` (0 à 1). Rend la saison où elle déborde (0 à 3), ou `null`. */
export function monter(v: VivantSim, cle: string, part: number): number | null {
  const avant = v.envies[cle] ?? auDepart(v, cle);
  const hausse = Math.round(Math.min(1, Math.max(0, part)) * DEBORDE);
  v.envies[cle] = Math.min(DEBORDE, avant + hausse);
  if (hausse <= 0 || avant + hausse < DEBORDE) return null;
  return Math.min(3, Math.max(0, Math.ceil(((DEBORDE - avant) / hausse) * 4) - 1));
}
/** La décision est prise : l'envie retombe. */
export const retomber = (v: VivantSim, cle: string): void => void (v.envies[cle] = 0);
