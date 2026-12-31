import { plafondDeMagie } from "../../canalisation";
import { sourcesNaturelles } from "../../../nature/sourcesMagiques";
import { TEINTES, type Teinte } from "../../../nature/teintes";
import { SeededRng } from "../../../dice/rng";
import { CLES_D_ECARTS } from "../../courants";
import { languesDuMonde, type Langue } from "../../langue";
import { NB_AXES as NOMBRE_D_AXES } from "../../moeurs";
import { CONDUITES, FINS_DE_PUISSANCE, GENRES_DE_PUISSANCE, hostile, MAGIE_CONNUE, PUISSANCES, type Conduite, type FinDePuissance, type GenreDePuissance } from "../../puissances";
import { CLES_DE_TRACES, type CleDeTrace } from "../../reponses";
import { deriveSeed } from "../../seed";
import { FORMES_DE_MARQUE } from "../../violence";
import type { AbstractWorld } from "../../world";
import { givenName } from "../noms";
import type { HistoryEvent } from "../simulate";
import { tirage } from "./couches";
import { creuserLesGrands, villeQuiEnVit } from "./grandsDonjons";
import { retenirFleau, type WorldSimState } from "./etat";
import { eventId, idOf, type Cause, type SimEvent } from "./journal";
import type { MondeSim } from "./monde";
import { capitaleDe, religionPremiere, schismesDeLAnDernier } from "./religions";
import { partir } from "./reponses";
import { forceDe } from "./societe";

const NB_AXES = NOMBRE_D_AXES;

/**
 * V4-42 (spec §26) — la couche des puissances et de la magie.
 *
 * - **Les puissances** : un fait du journal en attire une près d'une ville ;
 *   elle tient la région (elle la vide, la rançonne, la protège ou y règne),
 *   puis finit tuée, endormie ou partie.
 * - **La magie** : la place qu'elle tient dans chaque ville, vers laquelle ses
 *   mœurs, sa foi et ses lois la mènent. Elle ouvre des réponses aux crises
 *   (`reponses.ts` la lit) ; et une crise y pousse parfois quelqu'un à tenter
 *   trop grand.
 * - **Les terres marquées**, maudites ou sacrées, qui s'effacent en siècles.
 * - **Les prodiges** : ce que l'empreinte magique du monde relit (V4-98).
 *
 * Elle ne tue et ne chasse des gens qu'avant la fenêtre de convergence : au
 * présent, la population de la carte compte déjà ce qu'elle a fait.
 *
 * Tirages : la graine de la couche (`tirage`). L'état se sérialise tel quel.
 */

/** Une puissance en place : rang du genre, rang de la conduite, ville du siège, année, son fait et son nom. */
export interface PuissanceSim {
  genre: number;
  conduite: number;
  siege: number;
  debut: number;
  source: string;
  nom: string;
  /** V4-360 — elle creuse un grand donjon ; absent : non. */
  grand?: true;
}

/** Une terre marquée : ville, 1 sacrée ou 0 maudite, année, force (0 à 1), le fait d'où elle vient. */
export type TerreMarqueeSim = [number, 0 | 1, number, number, string];

/** Ce qui a marqué la magie d'une terre : ville, rang dans `GENRES_DE_PRODIGE`, début, fin (`null` : toujours), rang de la teinte. */
export type ProdigeSim = [number, number, number, number | null, number];
export const GENRES_DE_PRODIGE = ["mage_war", "magic_disaster", "power", "marked_place"] as const;

export interface PuissancesSim {
  enPlace: PuissanceSim[];
  /** Par région : l'année jusqu'à laquelle aucune autre n'y vient. */
  repos: number[];
  terres: TerreMarqueeSim[];
  prodiges: ProdigeSim[];
  /** Par ville, la place de la magie (0 à 1 ; 0 aussi pour une ville morte). */
  magie: number[];
  /** Par ville, ce que les puissances et les terres font à son commerce, à ses morts et aux gens qu'elle nourrit : relu chaque année. */
  commerce: number[];
  morts: number[];
  plafond: number[];
  /** V4-360 — les villes qui vivent d'un grand donjon ; absent : aucune. */
  vivent?: number[];
}

/** Une puissance au plus pour tant de villes, une au moins. */
const VILLES_PAR_PUISSANCE = 60;
/** Une région souffle tant d'années avant d'en voir venir une autre. */
const REPOS = 100;
/** Ce qu'elle dure au moins. */
const DUREE_MIN = 10;
/** La chance de chaque fin, par an : une puissance hostile finit plus tôt, et le plus souvent abattue. */
const FIN_HOSTILE: readonly number[] = [0.009, 0.003, 0.003];
const FIN_PAISIBLE: readonly number[] = [0.002, 0.003, 0.004];
/** V4-360 — une puissance qui creuse un grand donjon finit cinq fois plus lentement : une ville a le temps d'en vivre (choix maison). */
const DUREE_D_UN_GRAND = 5;
/** Une ville entière sous sa main ; le reste de la région en reçoit cette part. */
const PART_DE_LA_REGION = 0.7;

interface Emprise {
  /** La part des gens qui meurent ou partent chaque année. */
  gens: number;
  commerce: number;
  richesse: number;
  morts: number;
}
const EMPRISE: Readonly<Record<Conduite, Emprise>> = {
  depopulates: { gens: 0.014, commerce: 0.5, richesse: 0, morts: 1 },
  ransoms: { gens: 0.005, commerce: 0.6, richesse: 0.02, morts: 1 },
  protects: { gens: 0, commerce: 1, richesse: 0, morts: 0.5 },
  rules: { gens: 0, commerce: 0.85, richesse: 0, morts: 1 },
};

/** Ce qu'une terre marquée fait aux gens qu'elle nourrit, à pleine force ; ce qu'une terre maudite perd par an ; et combien de force elle perd. */
const PLAFOND_MAUDIT = 0.45;
const PLAFOND_SACRE = 0.12;
const FUITE_MAUDITE = 0.004;
const USURE_MAUDITE = 0.003;
const USURE_SACREE = 0.002;
const OUBLI = 0.1;
/** Au-dessus, personne ne refonde une ville morte sur une terre maudite. */
const TERRE_INTERDITE = 0.3;
/** Les terres et la magie bougent tous les dix ans, de dix ans d'un coup. */
const PAS = 10;
/** La magie d'une ville fait ce chemin vers sa cible, par pas. */
const PENTE_DE_LA_MAGIE = 0.12;
/** Un courant suivi par moins de gens n'est jamais le premier d'une ville. */
const FOI_SUIVIE = 0.1;
/** Un sortilège trop grand : sa chance dans une ville frappée, à pleine magie ; ses morts, et la richesse qu'il emporte. */
const SORTILEGE = 0.02;
const SORTILEGE_MORTS: readonly [number, number] = [0.03, 0.09];
const SORTILEGE_RICHESSE = 0.2;
/** Un massacre maudit parfois la terre ; le lieu où naît un courant devient parfois sacré. */
const MASSACRE_MAUDIT = 0.2;
const COURANT_SACRE = 0.3;
/** L'empreinte d'un prodige s'efface en trois siècles (`empreinte.ts`) : passé ce temps, on l'oublie. */
const MEMOIRE_DES_PRODIGES = 300;

/** Les chances qu'un fait attire chaque genre ; la première qui sort l'emporte. */
type Attrait = readonly (readonly [GenreDePuissance, number])[];
const APRES_UNE_RUINE: Attrait = [["undead_lord", 0.35], ["dragon", 0.2]];
const APRES_UN_SAC: Attrait = [["undead_lord", 0.12], ["dragon", 0.06]];
const APRES_UN_MASSACRE: Attrait = [["undead_lord", 0.2], ["fiend", 0.2]];
const APRES_UNE_EPIDEMIE: Attrait = [["undead_lord", 0.15]];
const APRES_UNE_CATASTROPHE: Attrait = [["guardian", 0.004]];
const APRES_UNE_TERRE_A_BOUT: Attrait = [["guardian", 0.02]];
const APRES_UN_SORTILEGE: Attrait = [["fiend", 0.35]];
const APRES_UN_AGE_D_OR: Attrait = [["dragon", 0.5]];
const LES_MAGES: Attrait = [["archmage", 0.25]];
/** Une grande épidémie : à partir de tant de villes. */
const GRANDE_EPIDEMIE = 5;

const RANG = Object.fromEntries(CLES_DE_TRACES.map((k, r) => [k, r])) as Record<CleDeTrace, number>;
const DON = CLES_D_ECARTS.indexOf("sacred_magic");
const FAUTE = CLES_D_ECARTS.indexOf("forbidden_magic");
const MASSACRE = FORMES_DE_MARQUE.indexOf("massacre");
const SAC = FORMES_DE_MARQUE.indexOf("sack");

export interface TravailPuissances {
  world: AbstractWorld;
  indiceDe: Map<string, number>;
  /** Le début de l'année dans le journal, comme pour les réponses. */
  debutDuJournal: number;
  /** Le début de la fenêtre de convergence (`Infinity` : aucune). */
  convergence: number;
  /** La force de la source naturelle de magie de chaque ville (0 à 1). */
  source: Float64Array;
  /** Les langues du monde, lues au premier nom à donner. */
  langues: Map<string, Langue> | null;
  /** V4-360 — par ville, le rang de sa terre (les villes que des routes relient), de la plus peuplée de villes à la moindre ; lu au premier besoin. */
  terreDe?: Int32Array;
}

export function travailPuissances(world: AbstractWorld, monde: MondeSim): TravailPuissances {
  const indiceDe = new Map(monde.siteIds.map((id, i) => [id, i]));
  const source = new Float64Array(monde.siteIds.length);
  for (const s of sourcesNaturelles(world)) source[indiceDe.get(s.siteId)!] = s.force / 3;
  return { world, indiceDe, debutDuJournal: 0, convergence: Infinity, source, langues: null };
}

type Emit = (event: HistoryEvent, cause?: Cause) => void;

// ——— Ce que les autres couches lisent ———

/** Ce que la puissance qui tient la ville laisse passer de son commerce (1 : tout). */
export const commerceTenu = (state: WorldSimState, i: number): number => state.puissances?.commerce[i] ?? 1;
/** Ce qu'un gardien épargne des morts d'une catastrophe ou d'un sac (1 : rien). */
export const mortsSousGarde = (state: WorldSimState, i: number): number => state.puissances?.morts[i] ?? 1;
/** Ce que la terre marquée change aux gens que la ville nourrit (1 : rien). */
export const plafondMarque = (state: WorldSimState, i: number): number => state.puissances?.plafond[i] ?? 1;
/** Une ville morte sur une terre maudite, que personne ne refonde. */
export const terreInterdite = (state: WorldSimState, i: number): boolean => state.puissances?.terres.some((t) => t[0] === i && t[1] === 0 && t[3] >= TERRE_INTERDITE) === true;

// ——— La magie ———

/** Ce vers quoi tend la magie d'une ville (pur). `foi` : 1 si sa foi en fait un don, −1 une faute. */
export function cibleDeMagie(p: { nouveaute: number; ouverture: number; piete: number; source: number; ecole: number; interdit: number; foi: number; mage: boolean }): number {
  const v = 0.28 + 0.25 * p.nouveaute + 0.12 * p.ouverture - 0.12 * Math.max(0, p.piete) + 0.35 * p.source + 0.3 * p.ecole - 0.35 * p.interdit + 0.2 * p.foi + (p.mage ? 0.2 : 0);
  return Math.min(1, Math.max(0, v));
}

/** Les courants qui ont un avis sur la magie : ceux qui en font un don, et ceux qui en font une faute. */
interface FoisDeLaMagie {
  dons: readonly number[];
  fautes: readonly number[];
}
function foisDeLaMagie(state: WorldSimState): FoisDeLaMagie {
  const qui = (ecart: number) => (state.religions?.ecarts ?? []).flatMap((e, k) => (e.includes(ecart) ? [k] : []));
  return { dons: qui(DON), fautes: qui(FAUTE) };
}

/** Ce que la foi première de la ville pense de la magie. On ne la cherche que si l'un de ces courants y est assez suivi pour l'être. */
function foiEtMagie(state: WorldSimState, i: number, f: FoisDeLaMagie): number {
  const r = state.religions;
  if (r === undefined) return 0;
  const suivi = (k: number) => r.parts[i * r.capacite + k] >= FOI_SUIVIE;
  if (!f.dons.some(suivi) && !f.fautes.some(suivi)) return 0;
  const premiere = religionPremiere(r, i);
  return f.dons.includes(premiere) ? 1 : f.fautes.includes(premiere) ? -1 : 0;
}

function magieVisee(state: WorldSimState, t: TravailPuissances, i: number, mages: ReadonlySet<number>, fois: FoisDeLaMagie): number {
  const m = state.moeurs?.villes;
  const traces = state.reponses?.traces[i];
  let ecole = 0;
  let interdit = 0;
  if (traces) {
    for (const x of traces) {
      if (x[0] === RANG.magic_school) ecole = x[1];
      else if (x[0] === RANG.magic_ban) interdit = x[1];
    }
  }
  // V4-39 : une école enseigne aussi la magie, un tribunal de la foi la poursuit ; moitié moins qu'une école de magie ou qu'un interdit.
  ecole = Math.max(ecole, 0.5 * forceDe(state, i, "school"));
  interdit = Math.max(interdit, 0.5 * forceDe(state, i, "faith_tribunal"));
  return Math.min(plafondDeMagie(t.world.canalisation), cibleDeMagie({ nouveaute: m?.[i * NB_AXES] ?? 0, ouverture: m?.[i * NB_AXES + 2] ?? 0, piete: m?.[i * NB_AXES + 3] ?? 0, source: t.source[i], ecole, interdit, foi: foiEtMagie(state, i, fois), mage: mages.has(i) }));
}

/** Les villes d'une région où un mage hors du commun règne ou veille. */
function villesDUnMage(state: WorldSimState, monde: MondeSim): Set<number> {
  const mage = GENRES_DE_PUISSANCE.indexOf("archmage");
  return new Set(state.puissances!.enPlace.flatMap((p) => (p.genre === mage && !hostile(CONDUITES[p.conduite]) ? tenues(monde, p.siege) : [])));
}

function vieillirLaMagie(state: WorldSimState, monde: MondeSim, t: TravailPuissances): void {
  const magie = state.puissances!.magie;
  const mages = villesDUnMage(state, monde);
  const fois = foisDeLaMagie(state);
  for (let i = 0; i < magie.length; i++) {
    if (!state.sites[i].founded) {
      magie[i] = 0;
      continue;
    }
    const cible = magieVisee(state, t, i, mages, fois);
    magie[i] = magie[i] === 0 ? cible : magie[i] + PENTE_DE_LA_MAGIE * (cible - magie[i]);
  }
}

export function puissancesInitiales(state: WorldSimState, monde: MondeSim, t: TravailPuissances): PuissancesSim {
  const n = monde.siteIds.length;
  const un = () => new Array<number>(n).fill(1);
  const aucune = new Set<number>();
  const fois = foisDeLaMagie(state);
  return {
    enPlace: [],
    repos: monde.regionIds.map(() => 0),
    terres: [],
    prodiges: [],
    magie: monde.siteIds.map((_, i) => (state.sites[i].founded ? magieVisee(state, t, i, aucune, fois) : 0)),
    commerce: un(),
    morts: un(),
    plafond: un(),
  };
}

// ——— L'emprise ———

/** Les villes qu'une puissance tient depuis ce siège : sa région ; hors des provinces, la ville et ses voisines par la terre. */
function tenues(monde: MondeSim, siege: number): readonly number[] {
  const r = monde.region[siege];
  if (!monde.regionSeule[r]) return monde.regionVilles[r];
  return [siege, ...monde.voisins[siege].filter((_, v) => monde.voisinsMer[siege][v] === 0)];
}

/** Ce fait pèse-t-il encore sur les gens ? Au présent, la carte a déjà tout compté ; après, seulement ce qui est né depuis. */
const pese = (state: WorldSimState, t: TravailPuissances, year: number, depuis: number): boolean => (year < state.presentYear ? year < t.convergence : depuis >= state.presentYear);

/** Relit ce que les puissances et les terres font à chaque ville. */
function relireLEmprise(state: WorldSimState, monde: MondeSim, t: TravailPuissances, year: number): void {
  const p = state.puissances!;
  p.commerce.fill(1);
  p.morts.fill(1);
  p.plafond.fill(1);
  for (const x of p.enPlace) {
    const e = EMPRISE[CONDUITES[x.conduite]];
    const vit = x.grand ? villeQuiEnVit(state, monde, x.siege) : -1;
    for (const i of tenues(monde, x.siege)) {
      // V4-360 : à la ville qui vit de son donjon, on vend et on achète ce qui en sort.
      if (i === vit) continue;
      const part = i === x.siege ? 1 : PART_DE_LA_REGION;
      p.commerce[i] = Math.min(p.commerce[i], 1 - part * (1 - e.commerce));
      p.morts[i] = Math.min(p.morts[i], 1 - part * (1 - e.morts));
    }
  }
  for (const [i, sacree, depuis, force] of p.terres) if (pese(state, t, year, depuis)) p.plafond[i] = sacree === 1 ? 1 + PLAFOND_SACRE * force : 1 - PLAFOND_MAUDIT * force;
}

/** Une part des gens d'une ville s'en va : la moitié meurt, l'autre part chez une voisine. */
function vider(state: WorldSimState, monde: MondeSim, i: number, part: number): void {
  const p = state.population;
  p.pop[i] *= 1 - part / 2;
  partir(state, monde, i, part / 2, false);
}

function peser(state: WorldSimState, year: number, monde: MondeSim, t: TravailPuissances): void {
  const s = state.puissances!;
  for (const x of s.enPlace) {
    const e = EMPRISE[CONDUITES[x.conduite]];
    // V4-360 : à qui creuse, les gens viennent d'eux-mêmes ; elle ne vide plus le pays.
    if (x.grand || e.gens === 0 || !pese(state, t, year, x.debut)) continue;
    for (const i of tenues(monde, x.siege)) {
      if (!state.sites[i].founded) continue;
      const part = i === x.siege ? 1 : PART_DE_LA_REGION;
      vider(state, monde, i, e.gens * part);
      state.economie.richesse[i] *= 1 - e.richesse * part;
      state.population.dernierFleau[i] = "puissance";
    }
  }
  for (const [i, sacree, depuis, force] of s.terres) if (sacree === 0 && state.sites[i].founded && pese(state, t, year, depuis)) vider(state, monde, i, FUITE_MAUDITE * force);
}

// ——— Les terres et les prodiges ———

/** Marque une terre : une seule marque par ville, la plus forte. */
function marquerLaTerre(state: WorldSimState, i: number, sacree: 0 | 1, year: number, force: number, source: string, teinte: Teinte): void {
  const s = state.puissances!;
  const deja = s.terres.findIndex((x) => x[0] === i);
  if (deja >= 0 && s.terres[deja][3] >= force) return;
  if (deja >= 0) finirLaMarque(state, deja, year);
  s.terres.push([i, sacree, year, Math.min(1, force), source]);
  s.prodiges.push([i, GENRES_DE_PRODIGE.indexOf("marked_place"), year, null, TEINTES.indexOf(teinte)]);
}

function finirLaMarque(state: WorldSimState, q: number, year: number): void {
  const s = state.puissances!;
  const [i, , depuis] = s.terres[q];
  const lieu = GENRES_DE_PRODIGE.indexOf("marked_place");
  for (const p of s.prodiges) if (p[0] === i && p[1] === lieu && p[2] === depuis && p[3] === null) p[3] = year;
  s.terres.splice(q, 1);
}

function vieillirLesTerres(state: WorldSimState, year: number): void {
  const s = state.puissances!;
  for (let q = s.terres.length - 1; q >= 0; q--) {
    const x = s.terres[q];
    x[3] -= PAS * (x[1] === 1 ? USURE_SACREE : USURE_MAUDITE);
    if (x[3] < OUBLI) finirLaMarque(state, q, year);
  }
  s.prodiges = s.prodiges.filter((p) => p[3] === null || year - p[3] < MEMOIRE_DES_PRODIGES);
}

// ——— Les venues et les fins ———

function choisir<T>(poids: readonly (readonly [T, number])[], u: number): T {
  let reste = u * poids.reduce((a, [, p]) => a + p, 0);
  for (const [x, p] of poids) if ((reste -= p) < 0) return x;
  return poids[poids.length - 1][0];
}

/** Un nom à elle : dans la langue du premier peuple de la ville pour qui fut une personne, d'ailleurs pour les autres. */
function nommerLaPuissance(state: WorldSimState, monde: MondeSim, t: TravailPuissances, genre: GenreDePuissance, i: number, source: string): string {
  const { parts, nbParts: K } = state.population;
  let premier = 0;
  for (let k = 1; k < K; k++) if (parts[i * K + k] > parts[i * K + premier]) premier = k;
  t.langues ??= languesDuMonde(t.world);
  const personne = genre === "archmage" || genre === "undead_lord";
  return givenName(new SeededRng(deriveSeed(t.world.seed, "history:puissance", source)), personne ? t.langues.get(monde.peupleIds[premier] ?? "") : null);
}

/** Un fait attire-t-il une puissance ici ? Une seule par région, et d'autant moins que le monde en porte déjà. */
function attirer(state: WorldSimState, year: number, graine: number, monde: MondeSim, t: TravailPuissances, i: number, attrait: Attrait, cause: string, emit: Emit): void {
  if (i < 0) return;
  const s = state.puissances!;
  const r = monde.region[i];
  const place = Math.max(1, Math.round(monde.siteIds.length / VILLES_PAR_PUISSANCE));
  const vide = 1 - s.enPlace.length / place;
  if (vide <= 0 || s.repos[r] > year || s.enPlace.some((p) => monde.region[p.siege] === r)) return;
  if (!tenues(monde, i).some((j) => state.sites[j].founded)) return;
  const u = tirage(graine, i, 0);
  let seuil = 0;
  for (const [genre, chance] of attrait) {
    seuil += chance * vide;
    if (u >= seuil) continue;
    const conduite = choisir(PUISSANCES[genre].conduites, tirage(graine, i, 1));
    const siteId = monde.siteIds[i];
    const source = eventId("power_rise", year, `${siteId}:${genre}`);
    const nom = nommerLaPuissance(state, monde, t, genre, i, source);
    s.enPlace.push({ genre: GENRES_DE_PUISSANCE.indexOf(genre), conduite: CONDUITES.indexOf(conduite), siege: i, debut: year, source, nom });
    const teintes = PUISSANCES[genre].teintes;
    s.prodiges.push([i, GENRES_DE_PRODIGE.indexOf("power"), year, null, TEINTES.indexOf(teintes[Math.floor(tirage(graine, i, 2) * teintes.length)])]);
    emit({ kind: "power_rise", year, siteId, power: genre, name: nom, conduct: conduite, siteIds: tenues(monde, i).filter((j) => state.sites[j].founded).slice(0, 20).map((j) => monde.siteIds[j]) }, { kind: "attrait", because: [cause] });
    return;
  }
}

/** La fin d'une puissance cette année, ou `null`. */
export function finDeLAnnee(p: { hostile: boolean; force: number; magie: number; desert: boolean; /** V4-360 : elle creuse un grand donjon. */ grand?: boolean }, u: number): FinDePuissance | null {
  if (p.desert) return "gone";
  const chances = p.hostile ? FIN_HOSTILE : FIN_PAISIBLE;
  // On abat une puissance hostile quand on aime les armes et qu'on a des mages.
  const abattre = p.hostile ? (1 + 0.6 * p.force) * (1 + p.magie) : 1;
  let reste = p.grand ? u * DUREE_D_UN_GRAND : u;
  for (let q = 0; q < chances.length; q++) if ((reste -= chances[q] * (q === 0 ? abattre : 1)) < 0) return FINS_DE_PUISSANCE[q];
  return null;
}

/** Elle finit : sa région souffle, sa terre s'en souvient, et la frise le dit. L'appelant l'ôte de `enPlace`. */
function achever(state: WorldSimState, year: number, monde: MondeSim, x: PuissanceSim, fin: FinDePuissance, parQui: string | null, because: readonly string[], emit: Emit): void {
  const s = state.puissances!;
  const i = x.siege;
  const genre = GENRES_DE_PUISSANCE[x.genre];
  const siteId = monde.siteIds[i];
  const evenement: Extract<HistoryEvent, { kind: "power_end" }> = { kind: "power_end", year, sinceYear: x.debut, siteId, power: genre, name: x.nom, conduct: CONDUITES[x.conduite], how: fin, stateId: parQui };
  s.repos[monde.region[i]] = year + REPOS;
  const force = GENRES_DE_PRODIGE.indexOf("power");
  for (const p of s.prodiges) if (p[0] === i && p[1] === force && p[2] === x.debut && p[3] === null) p[3] = year;
  const terre = PUISSANCES[genre].terre;
  // Plus elle est restée, plus la terre s'en souvient.
  if (terre) marquerLaTerre(state, i, terre === "sacred" ? 1 : 0, year, Math.min(1, 0.5 + (year - x.debut) / 200), idOf(evenement), terre === "sacred" ? "life" : "death");
  emit(evenement, { kind: "puissance", because: [x.source, ...because] });
}

/** V4-360 — le personnage l'a vaincue au fond de son donjon (`faits.ts`) : elle finit cette année-là. `false` : elle n'était plus là. */
export function vaincreLaPuissance(state: WorldSimState, year: number, monde: MondeSim, source: string, fait: string, emit: Emit): boolean {
  const s = state.puissances;
  const x = s?.enPlace.find((p) => p.source === source);
  if (!s || !x) return false;
  s.enPlace = s.enPlace.filter((p) => p !== x);
  achever(state, year, monde, x, "slain", null, [fait], emit);
  return true;
}

function finir(state: WorldSimState, year: number, graine: number, monde: MondeSim, t: TravailPuissances, emit: Emit): void {
  const s = state.puissances!;
  s.enPlace = s.enPlace.filter((x) => {
    if (year - x.debut < DUREE_MIN) return true;
    const i = x.siege;
    const conduite = CONDUITES[x.conduite];
    const e = state.politique.maitre[i] ?? -1;
    const cap = e < 0 ? i : capitaleDe(state, t, e);
    const ici = tenues(monde, i);
    const fin = finDeLAnnee(
      { hostile: hostile(conduite), force: cap < 0 ? 0 : (state.moeurs?.villes[cap * NB_AXES + 5] ?? 0), magie: Math.max(...ici.map((j) => s.magie[j])), desert: !ici.some((j) => state.sites[j].founded), ...(x.grand ? { grand: true } : {}) },
      tirage(graine, i, 3),
    );
    if (fin === null) return true;
    achever(state, year, monde, x, fin, fin === "slain" && e >= 0 ? state.states[e].id : null, [], emit);
    return false;
  });
}

/** La ville la plus riche de l'État, à la mesure de ses gens. */
function laPlusRiche(state: WorldSimState, e: number): number {
  let mieux = -1;
  let valeur = 0;
  const { maitre } = state.politique;
  for (let i = 0; i < maitre.length; i++) {
    if (maitre[i] !== e || !state.sites[i].founded) continue;
    const v = state.economie.richesse[i] * state.population.pop[i];
    if (v > valeur) [mieux, valeur] = [i, v];
  }
  return mieux;
}

/** Les villes de cette crise où quelqu'un peut vouloir tout sauver d'un sort. */
function villesFrappees(e: SimEvent): readonly string[] {
  switch (e.kind) {
    case "epidemic":
    case "famine":
    case "drought":
    case "locusts":
      return e.siteIds;
    case "town_taken":
      return [e.siteId];
    default:
      return [];
  }
}

/** Un sort trop grand pour qui le lance : des morts, une terre maudite, et parfois ce qu'il a fait venir. */
function sortileges(state: WorldSimState, year: number, graine: number, monde: MondeSim, t: TravailPuissances, crise: SimEvent, emit: Emit): void {
  const s = state.puissances!;
  for (const id of villesFrappees(crise)) {
    const i = t.indiceDe.get(id) ?? -1;
    if (i < 0 || !state.sites[i].founded || s.magie[i] < MAGIE_CONNUE || tirage(graine, i, 10) >= SORTILEGE * s.magie[i]) continue;
    // Une même terre n'en porte pas deux à la fois.
    if (s.terres.some((x) => x[0] === i && x[1] === 0)) continue;
    const morts = SORTILEGE_MORTS[0] + SORTILEGE_MORTS[1] * tirage(graine, i, 11);
    const evenement: Extract<HistoryEvent, { kind: "magic_disaster" }> = { kind: "magic_disaster", year, siteId: id, deaths: Math.round(state.population.pop[i] * morts) };
    state.population.pop[i] *= 1 - morts;
    state.population.dernierFleau[i] = "sortilege";
    state.economie.richesse[i] *= 1 - SORTILEGE_RICHESSE;
    retenirFleau(state.fleaux[i], [year, "magic_disaster", morts]);
    const teinte = Math.floor(tirage(graine, i, 12) * TEINTES.length);
    s.prodiges.push([i, GENRES_DE_PRODIGE.indexOf("magic_disaster"), year, year, teinte]);
    marquerLaTerre(state, i, 0, year, 0.5 + 0.4 * tirage(graine, i, 13), idOf(evenement), TEINTES[teinte]);
    emit(evenement, { kind: "sortilege", because: [idOf(crise)] });
    attirer(state, year, graine, monde, t, i, APRES_UN_SORTILEGE, idOf(evenement), emit);
  }
}

function lireLeFait(state: WorldSimState, year: number, graine: number, monde: MondeSim, t: TravailPuissances, e: SimEvent, emit: Emit): void {
  const s = state.puissances!;
  const venir = (id: string | undefined, attrait: Attrait) => attirer(state, year, graine, monde, t, t.indiceDe.get(id ?? "") ?? -1, attrait, idOf(e), emit);
  switch (e.kind) {
    case "ruin":
      // Une ville que la convergence vide n'a pas de drame à raconter.
      if (e.reason !== "exode") venir(e.siteId, APRES_UNE_RUINE);
      break;
    case "epidemic":
      if (e.siteCount >= GRANDE_EPIDEMIE) venir(e.originSiteId, APRES_UNE_EPIDEMIE);
      break;
    case "flood":
    case "earthquake":
    case "storm":
    case "eruption":
      venir(e.siteIds[0], APRES_UNE_CATASTROPHE);
      break;
    case "land_ruined":
      venir(e.siteId, APRES_UNE_TERRE_A_BOUT);
      break;
    case "economic_era": {
      if (e.tone !== "age_d_or") break;
      const riche = laPlusRiche(state, state.states.findIndex((x) => x.id === e.stateId));
      venir(monde.siteIds[riche], riche >= 0 && s.magie[riche] >= MAGIE_CONNUE ? LES_MAGES : APRES_UN_AGE_D_OR);
      break;
    }
    case "war_end": {
      const cours = [e.attackers[0], e.defenders[0]].map((id) => capitaleDe(state, t, state.states.findIndex((x) => x.id === id)));
      const mages = cours.filter((c) => c >= 0 && s.magie[c] >= MAGIE_CONNUE);
      // Deux cours qui ont des mages s'en servent : la ville où la guerre s'est jouée en garde la marque.
      const ici = e.siteIds[0] ?? monde.siteIds[cours[1]];
      const i = t.indiceDe.get(ici ?? "") ?? -1;
      if (mages.length === 2 && i >= 0) s.prodiges.push([i, GENRES_DE_PRODIGE.indexOf("mage_war"), e.warYear, e.year, TEINTES.indexOf(tirage(graine, i, 20) < 0.5 ? "fire" : "storm")]);
      if (mages.length > 0) venir(monde.siteIds[mages[0]], LES_MAGES);
      break;
    }
    case "schism": {
      const i = t.indiceDe.get(e.siteIds[0] ?? "") ?? -1;
      if (i >= 0 && tirage(graine, i, 21) < COURANT_SACRE) marquerLaTerre(state, i, 1, year, 0.7, idOf(e), "light");
      break;
    }
  }
}

/** Les sacs et les massacres de l'an dernier, écrits après cette couche. */
function violencesDeLAnDernier(state: WorldSimState, year: number, graine: number, monde: MondeSim, t: TravailPuissances, emit: Emit): void {
  const marques = state.violences?.marques;
  if (marques === undefined) return;
  for (let i = 0; i < marques.length; i++) {
    for (const m of marques[i]) {
      if (m[0] !== year - 1 || (m[1] !== SAC && m[1] !== MASSACRE)) continue;
      const source = eventId("violence", m[0], `${monde.siteIds[i]}:${FORMES_DE_MARQUE[m[1]]}`);
      attirer(state, year, graine, monde, t, i, m[1] === SAC ? APRES_UN_SAC : APRES_UN_MASSACRE, source, emit);
      if (m[1] === MASSACRE && tirage(graine, i, 22) < MASSACRE_MAUDIT) marquerLaTerre(state, i, 0, year, 0.6, source, "death");
    }
  }
}

export function stepPuissances(state: WorldSimState, year: number, graine: number, monde: MondeSim, t: TravailPuissances, journal: readonly SimEvent[], emit: Emit): void {
  const s = state.puissances;
  if (s === undefined) return;
  finir(state, year, graine, monde, t, emit);
  // Ce que la couche écrit elle-même n'est pas relu.
  const fin = journal.length;
  for (let q = t.debutDuJournal; q < fin; q++) {
    lireLeFait(state, year, graine, monde, t, journal[q], emit);
    sortileges(state, year, graine, monde, t, journal[q], emit);
  }
  for (const e of schismesDeLAnDernier(state, year, monde)) lireLeFait(state, year, graine, monde, t, { ...e, importance: 0 }, emit);
  violencesDeLAnDernier(state, year, graine, monde, t, emit);
  creuserLesGrands(state, monde, t);
  peser(state, year, monde, t);
  if ((year - state.startYear) % PAS === 0) {
    vieillirLesTerres(state, year);
    vieillirLaMagie(state, monde, t);
  }
  relireLEmprise(state, monde, t, year);
}

/** Les puissances en place, avec les villes qu'elles tiennent, pour le résumé du présent. */
export function puissancesAuPresent(state: WorldSimState, monde: MondeSim): [string, number, number, number, string, string[], string?][] {
  return (state.puissances?.enPlace ?? []).map((p) => {
    const vit = p.grand ? villeQuiEnVit(state, monde, p.siege) : -1;
    const villes = tenues(monde, p.siege).filter((i) => state.sites[i].founded).slice(0, 200).map((i) => monde.siteIds[i]);
    return vit < 0 ? [monde.siteIds[p.siege], p.genre, p.conduite, p.debut, p.nom, villes] : [monde.siteIds[p.siege], p.genre, p.conduite, p.debut, p.nom, villes, monde.siteIds[vit]];
  });
}
