import { INTIMATE_AXES, NB_INTIMES } from "../../intime";
import { MORES_AXES, NB_AXES as NOMBRE_D_AXES } from "../../moeurs";
import { NB_NOUVELLES_VALEURS, NOUVELLES_VALEURS } from "../../valeurs";
import { CLES_DE_TRACES, CRISES, POIDS_DE_SUBIR, REPONSES, TRACES, TRACES_MAX, VALEURS_DES_TRACES, type CleDeTrace, type Crise, type EffetsDeTrace, type ReponsePossible, type TracePresente } from "../../reponses";
import type { HistoryEvent } from "../simulate";
import { tirage } from "./couches";
import type { WorldSimState } from "./etat";
import { idOf, type Cause, type SimEvent } from "./journal";
import { melangerMoeurs } from "./moeurs";
import type { MondeSim } from "./monde";
import { melangerReligions, religionPremiere, schismesDeLAnDernier } from "./religions";
import { oubliDesSavoirs } from "./maisons";
import { effetDesInstitutions, forceDe } from "./societe";
import { compterLeScandale, jugementsDuPeuple } from "./scandales";
import { ANS_SANS_USAGE, estUnNouveauSavoir, estUnSavoir, issueDuPassage, peutTenir, portePar, type Keeper, type Porteur, type Savoir } from "../../savoirs";
import { ADMISE, FORMES_DE_SERVITUDE } from "../../servitude";
import type { CleDInstitution } from "../../societe";
import { villeDuSavoirDe } from "./savoirs";

/** Copié ici : lu des millions de fois par histoire, une constante du module évite un détour par l'export. */
const NB_AXES = NOMBRE_D_AXES;

/**
 * V4-36 (spec §15) — la couche des réponses aux crises.
 *
 * - **La crise** se lit dans le journal de l'année : c'est là qu'elle a un nom,
 *   une fin et des villes. Une société répond à une crise une fois qu'elle l'a
 *   traversée.
 * - **La réponse** se tire dans l'éventail de la crise (`REPONSES`), pondéré par
 *   les mœurs, la richesse, la stabilité, les traces déjà là et ce que la ville
 *   a déjà vécu. Souvent elle subit, et rien ne change.
 * - **La trace** se range sur la ville : une loi, une coutume, un savoir. Elle
 *   change la suite (`effetDe`, que lisent les autres couches), s'use si rien ne
 *   la rappelle, et voyage par les routes, la tutelle, les colons et les exodes.
 *
 * Tirages : la graine de la couche (`tirage`). L'état se sérialise tel quel.
 */

/** Une trace sur une ville : rang dans `CLES_DE_TRACES`, force (0 à 1), année, rang de la crise d'origine, 1 si elle vient d'ailleurs. */
export type TraceSim = [number, number, number, number, 0 | 1];

export interface ReponsesSim {
  /** Par ville, ses traces, au plus `TRACES_MAX`. */
  traces: TraceSim[][];
  /** Par ville et par crise (`CRISES.length` par ville) : combien de fois elle l'a vécue, et la dernière année où elle a eu à y répondre (−1 : jamais). */
  vecu: number[];
  derniere: number[];
  /** Les traces déjà vues au moins une fois dans ce monde, par rang (0 ou 1). */
  connues: number[];
  /** Ce que ses traces font à chaque facteur, par ville : relu de `traces` à chaque changement, absent de l'instantané. */
  facteurs: number[];
  /** V4-344 — par ville morte, le savoir que sa ruine garde (rang, année de la ruine) ; au seul réglage `savoirs` vivant. */
  ruines?: ([number, number] | null)[];
}

/** Une génération ne répond qu'une fois à un même genre de crise. */
export const GENERATION = 30;
/** Une trace s'use de 0,5 % par an ; deux fois plus vite dans une ville tombée sous la moitié de sa grandeur. */
const USURE = 0.005;
/** En dessous, la trace est oubliée. */
const OUBLI = 0.2;
/** La couche fait voyager les traces et les use tous les cinq ans, de cinq ans d'un coup. */
export const PAS_DES_TRACES = 5;
/** La chance, par pas, qu'une ville prenne une trace d'une voisine toute proche aux mêmes goûts. */
const VOYAGE = 0.08;
/** La chance, par pas, qu'une loi de la capitale gagne une ville tenue. */
const TUTELLE = 0.12;
/** La chance qu'une ville où arrive un exode y gagne un usage des gens venus. */
const PAR_L_EXODE = 0.3;
/** Une loi du royaume gagne d'emblée tant de ses villes, à cette force. */
const LOI_GAGNE = 0.6;
const LOI_FORCE = 0.6;
/** Ce qu'une trace apporte aux mœurs, par an et par axe, à pleine force. */
const POUSSEE = 0.002;
/** Partir : la part des gens qui s'en vont ; persécuter : la part de la minorité qui fuit. */
const PART_DE_L_EXIL = 0.08;
const PART_CHASSEE = 0.5;
/** Prendre les usages du vainqueur rapproche d'un quart des mœurs de sa capitale. */
const PART_DU_VAINQUEUR = 0.25;
/** Une famine d'une force moindre ne bouscule personne ; une catastrophe compte à partir de tant de morts (ou de richesse perdue, pour un incendie). */
const FAMINE_MARQUANTE = 0.25;
const CATASTROPHE_MARQUANTE = 0.03;
/** Une sécheresse d'un été se supporte ; à partir de tant d'années d'écart, elle oblige à changer. */
const SECHERESSE_MARQUANTE = 2;
const INCENDIE_MARQUANT = 0.25;
/** Un événement nomme au plus tant de villes. */
const VILLES_NOMMEES = 20;

const NC = CRISES.length;
const ECRIT = CLES_DE_TRACES.indexOf("writing");
const CAPTIFS = FORMES_DE_SERVITUDE.indexOf("war_captives");
const NT = CLES_DE_TRACES.length;
const RANG_DE = Object.fromEntries(CLES_DE_TRACES.map((k, r) => [k, r])) as Record<CleDeTrace, number>;

type Facteur = Exclude<keyof EffetsDeTrace, "stabilite">;
const FACTEURS = ["contagion", "virulence", "faim", "secheresse", "recolte", "terre", "croissance", "richesse", "accueil", "catastrophe", "guerre", "siege", "revolte", "mer", "chemins", "credit", "oubli"] as const satisfies readonly Facteur[];
/** L'écart à 1 de chaque facteur, par trace : lu à chaque ville et chaque année, donc à plat et sans objet. */
const ECART: Record<Facteur, Float64Array> = Object.fromEntries(FACTEURS.map((f) => [f, Float64Array.from(CLES_DE_TRACES, (k) => (TRACES[k].effets[f] ?? 1) - 1)])) as Record<Facteur, Float64Array>;
const STABILITE = Float64Array.from(CLES_DE_TRACES, (k) => TRACES[k].effets.stabilite ?? 0);
const MOEURS = CLES_DE_TRACES.map((k) => MORES_AXES.map((axe) => TRACES[k].moeurs?.[axe] ?? 0));
/** Les seuls axes que chaque trace pousse, et de combien. */
const POUSSEES = MOEURS.map((m) => m.flatMap((v, a) => (v === 0 ? [] : [[a, PAS_DES_TRACES * POUSSEE * v] as const])));
/** V4-49 — la même chose pour les usages de l'intime. */
const POUSSEES_INTIMES = CLES_DE_TRACES.map((k) => INTIMATE_AXES.flatMap((axe, a) => (TRACES[k].intimes?.[axe] === undefined ? [] : [[a, PAS_DES_TRACES * POUSSEE * TRACES[k].intimes[axe]] as const])));
/** V4-270 — et pour les valeurs nouvelles. */
const POUSSEES_VALEURS = CLES_DE_TRACES.map((k) => NOUVELLES_VALEURS.flatMap((v, a) => (VALEURS_DES_TRACES[k]?.[v] === undefined ? [] : [[a, PAS_DES_TRACES * POUSSEE * VALEURS_DES_TRACES[k]![v]!] as const])));
const LOI = CLES_DE_TRACES.map((k) => TRACES[k].loi === true);
/** Ce qu'on apprend et qui se perd : le reste est une loi, une coutume ou une foi. */
const SAVOIR = CLES_DE_TRACES.map((k) => TRACES[k].famille === "inventer");
const INTIME = CLES_DE_TRACES.map((k) => TRACES[k].intime === true);
/** Deux traces s'excluent dès que l'une chasse l'autre. */
const EXCLUES = CLES_DE_TRACES.map((k) => CLES_DE_TRACES.map((l) => (TRACES[k].chasse?.includes(l) || TRACES[l].chasse?.includes(k) ? 1 : 0)));

const NF = FACTEURS.length;
/** V4-233 — par ville, les facteurs puis ce que ses traces ajoutent à la stabilité : relu avec eux, au lieu d'être additionné chaque année. */
const PAR_VILLE = NF + 1;
/** Les seuls facteurs que chaque trace change : son rang, et l'écart à 1. */
const CHANGES = CLES_DE_TRACES.map((_, t) => FACTEURS.flatMap((f, q) => (ECART[f][t] === 0 ? [] : [[q, ECART[f][t]] as const])));
const RANG_DU_FACTEUR = Object.fromEntries(FACTEURS.map((f, q) => [f, q])) as Record<Facteur, number>;

/** Ce que les traces de la ville `i` font à un facteur : 1 quand rien ne le change (ou sans la couche). */
export function effetDe(state: WorldSimState, i: number, facteur: Facteur): number {
  const r = state.reponses;
  return r === undefined || i < 0 ? 1 : r.facteurs[i * PAR_VILLE + RANG_DU_FACTEUR[facteur]];
}

/** Relit les facteurs de la ville `i` d'après ses traces : à chaque fois que sa liste ou ses forces changent. */
function relireFacteurs(r: ReponsesSim, i: number): void {
  const liste = r.traces[i];
  const { facteurs } = r;
  const base = i * PAR_VILLE;
  for (let q = 0; q < NF; q++) facteurs[base + q] = 1;
  let stabilite = 0;
  // Relu pour chaque ville tous les cinq ans : par indice, sans défaire chaque trace ni chaque effet (V4-233).
  for (let k = 0; k < liste.length; k++) {
    const trace = liste[k][0];
    const force = liste[k][1];
    const change = CHANGES[trace];
    for (let q = 0; q < change.length; q++) facteurs[base + change[q][0]] *= 1 + change[q][1] * force;
    stabilite += STABILITE[trace] * force;
  }
  facteurs[base + NF] = stabilite;
}

/** Les facteurs de toutes les villes : au départ, et pour un instantané relu, qui ne les garde pas. */
export function facteursDesTraces(r: Omit<ReponsesSim, "facteurs">): ReponsesSim {
  const complet: ReponsesSim = { ...r, facteurs: new Array<number>(r.traces.length * PAR_VILLE).fill(1) };
  for (let i = 0; i < r.traces.length; i++) relireFacteurs(complet, i);
  return complet;
}

/**
 * V4-40 — un instantané écrit quand le catalogue était plus court : le
 * catalogue ne fait que grandir par la fin, on élargit donc les tableaux par
 * crise et par trace, à l'ancien rang de chacune.
 */
export function alignerLesReponses(r: Omit<ReponsesSim, "facteurs">): ReponsesSim {
  const n = r.traces.length;
  const avant = n > 0 ? r.vecu.length / n : NC;
  const elargir = (v: readonly number[], vide: number) => (avant === NC ? [...v] : Array.from({ length: n * NC }, (_, k) => (k % NC < avant ? (v[Math.floor(k / NC) * avant + (k % NC)] ?? vide) : vide)));
  return facteursDesTraces({ ...r, vecu: elargir(r.vecu, 0), derniere: elargir(r.derniere, -1), connues: Array.from({ length: NT }, (_, k) => r.connues[k] ?? 0) });
}

/** Ce que les traces de la ville `i` ajoutent à la stabilité de son État. */
export function stabiliteDesTraces(state: WorldSimState, i: number): number {
  return state.reponses?.facteurs[i * PAR_VILLE + NF] ?? 0;
}

export function reponsesInitiales(monde: MondeSim): ReponsesSim {
  const n = monde.siteIds.length;
  return facteursDesTraces({ traces: Array.from({ length: n }, () => []), vecu: new Array<number>(n * NC).fill(0), derniere: new Array<number>(n * NC).fill(-1), connues: new Array<number>(NT).fill(0) });
}

/** Ce qui pèse sur le choix d'une société : ses mœurs (−1 à 1), sa richesse et sa stabilité (−1 à 1), ses traces, et ce qu'elle a déjà vécu de cette crise. */
export interface Societe {
  moeurs: readonly number[];
  richesse: number;
  stabilite: number;
  traces: readonly number[];
  vecu: number;
  /** V4-49 — ses usages de l'intime (−1 à 1, dans l'ordre d'`INTIMATE_AXES`) ; absents sans les connaître. */
  intimes?: readonly number[];
  /** V4-40 — sa terre, de −1 (ingrate) à 1 (grasse) ; 0 sans la connaître. */
  terre?: number;
  /** V4-42 — la place de la magie dans la ville, de 0 à 1 ; 0 sans la connaître. */
  magie?: number;
}

const borner = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Le poids d'une réponse pour cette société (pur). */
export function poidsDe(r: ReponsePossible, s: Societe): number {
  let f = 1;
  if (r.moeurs) for (let a = 0; a < NB_AXES; a++) f *= borner(1 + (r.moeurs[MORES_AXES[a]] ?? 0) * (s.moeurs[a] ?? 0), 0.1, 3);
  if (r.intimes) for (let a = 0; a < NB_INTIMES; a++) f *= borner(1 + (r.intimes[INTIMATE_AXES[a]] ?? 0) * (s.intimes?.[a] ?? 0), 0.1, 3);
  f *= borner(1 + (r.richesse ?? 0) * s.richesse, 0.1, 3) * borner(1 + (r.stabilite ?? 0) * s.stabilite, 0.1, 3) * borner(1 + (r.terre ?? 0) * (s.terre ?? 0), 0.1, 3);
  // V4-42 : sans mages, personne ne guérit ni ne nourrit par la magie.
  if (r.magie !== undefined) f *= Math.min(3, r.magie * (s.magie ?? 0) ** 2);
  if (r.apres?.some((k) => s.traces.includes(RANG_DE[k]))) f *= 2;
  const famille = TRACES[r.trace].famille;
  // Ce qu'on a déjà vécu instruit : on s'organise et on invente davantage à la deuxième, à la troisième fois.
  if (famille === "s_organiser" || famille === "inventer") f *= 1 + 0.4 * Math.min(3, s.vecu);
  return r.base * f;
}

/** Le réglage `savoirs` simple : les savoirs de V4-343 ne naissent pas, le reste naît comme avant. */
const SANS_LES_NOUVEAUX = (cle: CleDeTrace) => !estUnNouveauSavoir(cle);

/** Le réglage `savoirs` vivant : un savoir ne naît ni n'arrive là où ce qu'il exige manque (§8.2, §8.4). */
function admiseIci(state: WorldSimState, monde: MondeSim, i: number): (cle: CleDeTrace) => boolean {
  if (monde.savoirs !== "alive") return SANS_LES_NOUVEAUX;
  return (cle) => !estUnSavoir(cle) || peutTenir(villeDuSavoirDe(state, monde, i, cle), cle);
}

/** La réponse que cette société tire de l'éventail d'une crise, `null` si elle la subit (pur ; `u` dans [0, 1)). */
export function choisirReponse(crise: Crise, s: Societe, u: number, admise: (cle: CleDeTrace) => boolean = SANS_LES_NOUVEAUX): CleDeTrace | null {
  const eventail = REPONSES[crise];
  // V4-343 : une réponse que la ville ne peut tenir pèse zéro ; l'éventail et le tirage restent ceux d'avant.
  const poids = eventail.map((r) => (admise(r.trace) ? poidsDe(r, s) : 0));
  let reste = u * poids.reduce((x, y) => x + y, POIDS_DE_SUBIR / (1 + 0.3 * Math.min(3, s.vecu)));
  for (let q = 0; q < poids.length; q++) {
    reste -= poids[q];
    if (reste < 0) return eventail[q].trace;
  }
  return null;
}

export interface TravailReponses {
  indiceDe: Map<string, number>;
  /** Le début de l'année dans le journal : la couche ne lit que ce que l'année a écrit. */
  debutDuJournal: number;
  /** V4-344 — qui tient un savoir dans la ville `i` (`detenteurs.ts`) ; présent au seul réglage `savoirs` vivant. */
  detenteur?: (state: WorldSimState, i: number, savoir: Savoir) => Keeper;
}

export function travailReponses(monde: MondeSim): TravailReponses {
  return { indiceDe: new Map(monde.siteIds.map((id, i) => [id, i])), debutDuJournal: 0 };
}

/** La capitale du moment d'un État (indice de ville, −1 : aucune). */
function capitaleDe(state: WorldSimState, t: TravailReponses, e: number): number {
  const s = state.states[e];
  return s === undefined ? -1 : (t.indiceDe.get(s.capitales[s.capitales.length - 1]?.[1] ?? s.capitalSiteId) ?? -1);
}

/** V4-344 — combien de fois un savoir a chassé un souvenir des huit places, par histoire ; hors de l'instantané. */
const CHASSES = new WeakMap<WorldSimState, number>();
export const souvenirsChasses = (state: WorldSimState): number => CHASSES.get(state) ?? 0;

/** Pose une trace sur une ville : ravivée si elle l'avait, sinon ajoutée, en chassant ses contraires ; au-delà du plafond, la plus faible s'en va. */
export function poser(state: WorldSimState, i: number, trace: number, force: number, year: number, crise: number, ailleurs: 0 | 1): void {
  const r = state.reponses;
  if (r === undefined) return;
  const liste = r.traces[i];
  const deja = liste.find((x) => x[0] === trace);
  if (deja) {
    if (force > deja[1]) {
      deja[1] = force;
      relireFacteurs(r, i);
    }
    return;
  }
  const garde = liste.filter((x) => EXCLUES[trace][x[0]] === 0);
  garde.push([trace, force, year, crise, ailleurs]);
  if (garde.length > TRACES_MAX) {
    let faible = 0;
    for (let q = 1; q < garde.length - 1; q++) if (garde[q][1] < garde[faible][1]) faible = q;
    // V4-344 (§8.9) : un savoir qui chasse un souvenir des huit places, compté pour le banc.
    if (SAVOIR[trace] && !SAVOIR[garde[faible][0]]) CHASSES.set(state, (CHASSES.get(state) ?? 0) + 1);
    garde.splice(faible, 1);
  }
  r.traces[i] = garde;
  relireFacteurs(r, i);
}

/** V4-219 — retire une trace d'une ville : ce que l'on y tenait n'a plus cours. */
export function oter(state: WorldSimState, i: number, cle: CleDeTrace): void {
  const r = state.reponses;
  if (r === undefined || !r.traces[i].some((x) => x[0] === RANG_DE[cle])) return;
  r.traces[i] = r.traces[i].filter((x) => x[0] !== RANG_DE[cle]);
  relireFacteurs(r, i);
}

/** Une ville fondée ou refondée : elle repart de zéro, avec les usages que ses colons apportent de leur mère. */
export function heriterDesTraces(state: WorldSimState, i: number, mere: number, year: number, monde?: MondeSim): void {
  const r = state.reponses;
  if (r === undefined) return;
  r.traces[i] = mere < 0 ? [] : r.traces[mere].filter((x) => x[1] >= 0.5).map((x) => [x[0], x[1] * 0.8, year, x[3], 1]);
  // V4-343 : les colons n'emportent que les savoirs que leur nouvelle ville peut tenir.
  if (monde?.savoirs === "alive") {
    const admise = admiseIci(state, monde, i);
    r.traces[i] = r.traces[i].filter((x) => !SAVOIR[x[0]] || admise(CLES_DE_TRACES[x[0]]!));
  }
  relireFacteurs(r, i);
  for (let c = 0; c < NC; c++) {
    r.vecu[i * NC + c] = 0;
    r.derniere[i * NC + c] = -1;
  }
}

function societeDe(state: WorldSimState, monde: MondeSim, i: number, crise: number): Societe {
  const e = state.politique.maitre[i] ?? -1;
  return {
    moeurs: state.moeurs ? state.moeurs.villes.slice(i * NB_AXES, (i + 1) * NB_AXES) : [],
    ...(state.moeurs?.intimes ? { intimes: state.moeurs.intimes.slice(i * NB_INTIMES, (i + 1) * NB_INTIMES) } : {}),
    richesse: borner(state.economie.richesse[i] - 1, -1, 1),
    // Une ville libre se gouverne comme elle peut : ni ferme ni en morceaux.
    stabilite: e < 0 ? 0 : 2 * state.states[e].stabilite - 1,
    traces: state.reponses!.traces[i].map((x) => x[0]),
    vecu: state.reponses!.vecu[i * NC + crise],
    terre: borner(2 * (monde.fertilite[i] - 0.7), -1, 1),
    magie: state.puissances?.magie[i] ?? 0,
  };
}

/** Une crise du journal, et qui y répond : des villes chacune pour soi, ou un État par sa capitale. */
type Epreuve = { crise: Crise; villes?: readonly string[]; etat?: string };

export function epreuveDe(e: HistoryEvent): Epreuve | null {
  switch (e.kind) {
    case "epidemic":
      return { crise: "epidemic", villes: e.siteIds };
    case "famine":
      return e.severity >= FAMINE_MARQUANTE ? { crise: "famine", villes: e.siteIds } : null;
    case "drought":
      return (e.endYear ?? e.year) - e.year >= SECHERESSE_MARQUANTE ? { crise: "drought", villes: e.siteIds } : null;
    case "flood":
    case "earthquake":
    case "storm":
      return e.deathShare >= CATASTROPHE_MARQUANTE ? { crise: "disaster", villes: e.siteIds } : null;
    case "locusts":
      return { crise: "disaster", villes: e.siteIds };
    case "eruption":
      return { crise: "disaster", villes: e.siteIds };
    case "land_ruined":
      return { crise: "land_ruin", villes: [e.siteId] };
    case "magic_disaster":
      return { crise: "magic_disaster", villes: [e.siteId] };
    case "fire":
      return e.wealthLoss >= INCENDIE_MARQUANT ? { crise: "disaster", villes: [e.siteId] } : null;
    case "town_taken":
      return { crise: "conquest", villes: [e.siteId] };
    case "war_end":
      return e.winner === null ? null : { crise: "defeat", etat: e.winner === "attackers" ? e.defenders[0] : e.attackers[0] };
    case "economic_era":
      return e.tone === "crise" ? { crise: "trade_ruin", etat: e.stateId } : null;
    case "schism":
      return { crise: "schism", villes: e.siteIds };
    case "state_birth":
      return e.fromStateId === null ? null : { crise: "revolt", etat: e.fromStateId };
    case "uprising":
      return { crise: "revolt", etat: e.fromStateId };
    case "servile_revolt":
      return e.stateId === null ? null : { crise: "servile_revolt", etat: e.stateId };
    default:
      return null;
  }
}

/** La voisine la plus accueillante de `i` pour qui doit partir, −1 : aucune. */
function voisineAccueillante(state: WorldSimState, monde: MondeSim, i: number): number {
  let vers = -1;
  let mieux = 0;
  const voisins = monde.voisins[i];
  for (let v = 0; v < voisins.length; v++) {
    const j = voisins[v];
    if (!state.sites[j].founded) continue;
    const attrait = (effetDe(state, j, "accueil") * (1 + 0.5 * (state.moeurs?.villes[j * NB_AXES + 2] ?? 0))) / (1 + monde.voisinsKm[i][v] / 50);
    if (attrait > mieux) [vers, mieux] = [j, attrait];
  }
  return vers;
}

/** `part` des gens de `i` (tous, ou les seules minorités) partent chez la voisine la plus accueillante, qui est rendue (−1 : personne ne part). */
export function partir(state: WorldSimState, monde: MondeSim, i: number, part: number, minoritesSeules: boolean, cible?: number): number {
  const vers = voisineAccueillante(state, monde, i);
  if (vers < 0) return -1;
  const p = state.population;
  const K = p.nbParts;
  let premier = 0;
  for (let k = 1; k < K; k++) if (p.parts[i * K + k] > p.parts[i * K + premier]) premier = k;
  const partDe = (k: number) => (minoritesSeules && (k === premier || (cible !== undefined && k !== cible)) ? 0 : part * p.parts[i * K + k]);
  let total = 0;
  for (let k = 0; k < K; k++) total += partDe(k);
  const partis = total * p.pop[i];
  if (partis <= 0) return -1;
  const avant = p.pop[vers];
  melangerReligions(state, vers, i, avant, partis);
  melangerMoeurs(state, vers, i, avant, partis);
  for (let k = 0; k < K; k++) p.parts[vers * K + k] = (p.parts[vers * K + k] * avant + partDe(k) * p.pop[i]) / (avant + partis);
  if (minoritesSeules) for (let k = 0; k < K; k++) p.parts[i * K + k] = (p.parts[i * K + k] - partDe(k)) / (1 - total);
  p.pop[i] -= partis;
  p.pop[vers] = avant + partis;
  return vers;
}

type Emit = (event: HistoryEvent, cause?: Cause) => void;

/** Une minorité compte à partir de tant de la ville. */
const MINORITE_MIN = 0.02;

/**
 * V4-270 (§1.5) — le peuple que les lois contre une minorité visent d'abord :
 * celui dont les pratiques scandalisent le plus le peuple le plus nombreux de
 * la ville. `undefined` sans scandale, ou sans valeurs des peuples : toutes les
 * minorités, comme avant.
 */
export function minoriteVisee(state: WorldSimState, monde: MondeSim, i: number): number | undefined {
  const p = state.population;
  const K = p.nbParts;
  let premier = 0;
  for (let k = 1; k < K; k++) if (p.parts[i * K + k] > p.parts[i * K + premier]) premier = k;
  const juges = jugementsDuPeuple(state, monde, i, premier);
  if (!juges) return undefined;
  let visee: number | undefined;
  let pire = 0;
  for (let k = 0; k < K; k++) {
    if (k === premier || p.parts[i * K + k] < MINORITE_MIN) continue;
    const autres = jugementsDuPeuple(state, monde, i, k);
    const n = autres ? compterLeScandale(juges, autres) : 0;
    if (n > pire) [visee, pire] = [k, n];
  }
  return visee;
}

/** Ce qu'une réponse fait sur l'instant, en plus de la trace qu'elle laisse. */
function surLInstant(state: WorldSimState, monde: MondeSim, t: TravailReponses, i: number, cle: CleDeTrace, year: number, graine: number, emit: Emit, because: readonly string[]): void {
  if (cle === "diaspora") {
    const vers = partir(state, monde, i, PART_DE_L_EXIL, false);
    // V4-344 : qui part emporte ce qu'il sait.
    if (vers >= 0 && t.detenteur) porter(state, monde, t, i, vers, "exile", tirage(graine, i, 70), year, emit, because);
  } else if (cle === "persecution") {
    // V4-344 : le savoir que tenait le peuple chassé part avec lui ; on le lit avant qu'il ne parte.
    const siens = t.detenteur ? state.reponses!.traces[i].filter((x) => SAVOIR[x[0]] && detenteurDe(state, t, i, x[0]) === "people") : [];
    const vers = partir(state, monde, i, PART_CHASSEE, true, minoriteVisee(state, monde, i));
    emporter(state, monde, i, vers, siens, year, emit, because);
  } else if (cle === "conqueror_ways") {
    const c = capitaleDe(state, t, state.politique.maitre[i] ?? -1);
    if (c >= 0 && c !== i && state.sites[c].founded) {
      melangerMoeurs(state, i, c, 1 - PART_DU_VAINQUEUR, PART_DU_VAINQUEUR);
      // V4-344 : les vainqueurs apportent les savoirs de leur État.
      if (t.detenteur) porter(state, monde, t, c, i, "conquest", 0, year, emit, because);
    }
  }
}

// ——— V4-344 : les porteurs (`specs/societes.md` §8.4) ———————————————————————————

/** La chance qu'un porteur fasse passer un savoir, quand il le peut (choix maison). */
const CHANCE_DU_PORTEUR = 0.5;
/**
 * Une ville relit ses savoirs (l'école, le temple, ce qui ne sert plus) à son
 * tour, une fois en vingt ans : le pas des réponses n'en porte qu'un quart.
 * À son tour, la chance qu'une école ou un temple envoie un savoir au loin (choix maison).
 */
const TOURS_DES_SAVOIRS = 4;
const CHANCE_DE_L_ECOLE = 0.5;
const CHANCE_DU_TEMPLE = 0.4;
/** Le temple cherche une ville de sa foi parmi tant, tirées d'un point de la carte. */
const TEMPLES_CHERCHES = 20;

/** Qui tient chaque savoir de chaque ville, lu une fois par année : hors de l'instantané. */
const DETENTEURS = new WeakMap<WorldSimState, { annee: number; lu: Map<number, Keeper> }>();
function detenteurDe(state: WorldSimState, t: TravailReponses, i: number, rang: number): Keeper {
  let c = DETENTEURS.get(state);
  if (c === undefined || c.annee !== state.year) DETENTEURS.set(state, (c = { annee: state.year, lu: new Map() }));
  const cle = i * NT + rang;
  let k = c.lu.get(cle);
  if (k === undefined) c.lu.set(cle, (k = t.detenteur!(state, i, CLES_DE_TRACES[rang] as Savoir)));
  return k;
}
/** Ce qu'un savoir retrouvé dans une ruine a de force. */
const FORCE_RETROUVEE = 0.5;

/** `j` reçoit de `i` le savoir `x` : s'il ne l'a pas, et s'il réunit ce qu'il exige. Écrit au journal ; `false` s'il ne prend pas. */
function passer(state: WorldSimState, monde: MondeSim, i: number, j: number, x: TraceSim, year: number, porteur: Porteur, emit: Emit, because: readonly string[]): boolean {
  const r = state.reponses!;
  const savoir = CLES_DE_TRACES[x[0]] as Savoir;
  // Qui le tenait a été regardé avant d'arriver ici (`porter`) : le reste est la règle du personnage aussi (V4-345).
  if (!state.sites[j].founded || issueDuPassage({ porteur, keeper: null, deja: r.traces[j].some((y) => y[0] === x[0]), admise: () => admiseIci(state, monde, j)(savoir) }) !== "prend") return false;
  poser(state, j, x[0], 0.6 * x[1] + 0.2, year, x[3], 1);
  if (!r.traces[j].some((y) => y[0] === x[0])) return false;
  emit({ kind: "knowledge_passed", year, knowledge: savoir, fromSiteId: monde.siteIds[i], siteId: monde.siteIds[j], carrier: porteur }, { kind: "savoir", because: [...because] });
  return true;
}

/** Ceux qui tenaient les savoirs `siens` de `i` s'en vont : `vers` les reçoit s'il le peut (−1 : personne), et `i` les perd. */
function emporter(state: WorldSimState, monde: MondeSim, i: number, vers: number, siens: readonly TraceSim[], year: number, emit: Emit, because: readonly string[]): void {
  for (const x of siens) {
    const savoir = CLES_DE_TRACES[x[0]] as Savoir;
    if (vers >= 0) passer(state, monde, i, vers, x, year, "exile", emit, because);
    oter(state, i, savoir);
    emit({ kind: "knowledge_lost", year, knowledge: savoir, siteId: monde.siteIds[i], reason: "holders_left" }, { kind: "savoir", because: [...because] });
  }
}

/** Ce que tient en propre une institution qu'on peut chasser : une guilde son secret, un clergé ce qu'il garde. */
const TENU_PAR: Partial<Record<CleDInstitution, Keeper>> = { craft_guilds: "guild_secret", temple_order: "clergy" };

/**
 * V4-344 (§8.5) — une guilde ou un ordre de temple qu'un pouvoir ou un vainqueur
 * chasse emporte ses savoirs chez la voisine la plus accueillante. Se lit tant
 * que l'institution est encore là ; rend ce qui se passe à son départ, ou
 * `null` si elle ne tenait rien. Une institution qui s'éteint d'elle-même (la
 * misère, l'oubli) laisse son savoir à la ville.
 */
export function savoirsQuiPartent(state: WorldSimState, monde: MondeSim, t: TravailReponses, i: number, institution: CleDInstitution): ((year: number, emit: Emit, because: readonly string[]) => void) | null {
  const keeper = TENU_PAR[institution];
  if (keeper === undefined || !t.detenteur || !state.reponses) return null;
  const siens = state.reponses.traces[i].filter((x) => SAVOIR[x[0]] && detenteurDe(state, t, i, x[0]) === keeper);
  if (siens.length === 0) return null;
  return (year, emit, because) => emporter(state, monde, i, voisineAccueillante(state, monde, i), siens, year, emit, because);
}

/** Le savoir le plus vif de `i` que ce porteur peut porter à `j`, qui ne l'a pas ; et s'il passe (`u` sous la chance). */
function porter(state: WorldSimState, monde: MondeSim, t: TravailReponses, i: number, j: number, porteur: Porteur, u: number, year: number, emit: Emit, because: readonly string[]): boolean {
  if (u >= CHANCE_DU_PORTEUR) return false;
  const r = state.reponses!;
  let mieux: TraceSim | undefined;
  for (const x of r.traces[i]) {
    if (!SAVOIR[x[0]] || x[1] < 0.4 || (mieux && x[1] <= mieux[1]) || r.traces[j].some((y) => y[0] === x[0])) continue;
    if (portePar(porteur, detenteurDe(state, t, i, x[0]))) mieux = x;
  }
  return mieux !== undefined && passer(state, monde, i, j, mieux, year, porteur, emit, because);
}

/** Les porteurs que le journal de l'année met en route : une union, un pacte, des captifs. */
function porteursDuJournal(state: WorldSimState, monde: MondeSim, t: TravailReponses, e: HistoryEvent, year: number, graine: number, emit: Emit): void {
  if (e.kind === "pact_signed" && (e.pact === "marriage" || e.pact === "trade" || e.pact === "tutelage")) {
    const porteur: Porteur = e.pact === "marriage" ? "marriage" : "pact";
    const capitales = e.stateIds.map((id) => capitaleDe(state, t, state.states.findIndex((x) => x.id === id))).filter((c) => c >= 0);
    for (const a of capitales) for (const b of capitales) if (a !== b) porter(state, monde, t, a, b, porteur, tirage(graine, a, 71 + (b % 7)), year, emit, [idOf(e)]);
  } else if (e.kind === "town_taken") {
    const i = t.indiceDe.get(e.siteId) ?? -1;
    const v = state.states.findIndex((x) => x.id === e.toStateId);
    const c = capitaleDe(state, t, v);
    if (i < 0 || c < 0 || c === i || (state.servitude?.formes[v]?.[CAPTIFS] ?? 0) !== ADMISE) return;
    porter(state, monde, t, i, c, "captives", tirage(graine, i, 79), year, emit, [idOf(e)]);
  }
}

/** Ce que l'école et le temple d'une ville envoient au loin, au pas des traces. */
function ecolesEtTemples(state: WorldSimState, monde: MondeSim, t: TravailReponses, i: number, year: number, graine: number, emit: Emit): void {
  if (tirage(graine, i, 80) < CHANCE_DE_L_ECOLE && forceDe(state, i, "school") > 0) {
    // « On vient de loin y apprendre » : une ville à deux étapes au plus (choix maison pour « dix jours »).
    const proches = [...new Set(monde.voisins[i].flatMap((j) => [j, ...monde.voisins[j]]))].filter((j) => j !== i);
    const j = proches[Math.floor(tirage(graine, i, 81) * proches.length)];
    if (j !== undefined) porter(state, monde, t, i, j, "school", 0, year, emit, []);
  }
  const rel = state.religions;
  if (rel === undefined || tirage(graine, i, 82) >= CHANCE_DU_TEMPLE) return;
  const x = state.reponses!.traces[i].find((y) => SAVOIR[y[0]] && y[1] >= 0.4 && detenteurDe(state, t, i, y[0]) === "clergy");
  const foi = x === undefined ? -1 : religionPremiere(rel, i);
  if (x === undefined || foi < 0) return;
  // De temple en temple, même loin : la première ville de la même foi qui ne le sait pas, d'un point tiré de la carte.
  const n = monde.siteIds.length;
  const depart = Math.floor(tirage(graine, i, 83) * n);
  for (let q = 0; q < Math.min(n, TEMPLES_CHERCHES); q++) {
    const j = (depart + q) % n;
    if (j === i || !state.sites[j].founded || state.reponses!.traces[j].some((y) => y[0] === x[0]) || religionPremiere(rel, j) !== foi) continue;
    if (passer(state, monde, i, j, x, year, "temple", emit, [])) return;
  }
}

/** Depuis quand ce qu'exige chaque savoir de chaque ville manque : hors de l'instantané (une histoire reprise recompte). */
const SANS_USAGE = new WeakMap<WorldSimState, Map<number, number>>();

/** Une société a-t-elle à répondre à cette crise ? `false` si la même génération l'a déjà eue à traverser. */
function eprouver(r: ReponsesSim, i: number, c: number, year: number): boolean {
  const k = i * NC + c;
  const derniere = r.derniere[k];
  if (derniere >= 0 && year - derniere < GENERATION) return false;
  r.derniere[k] = year;
  return true;
}

export function stepReponses(state: WorldSimState, year: number, graine: number, monde: MondeSim, t: TravailReponses, journal: readonly SimEvent[], emit: Emit): void {
  const r = state.reponses;
  if (r === undefined) return;
  const n = monde.siteIds.length;
  const vivants = t.detenteur !== undefined;
  // Une ville désertée emporte ses usages avec elle ; au réglage `savoirs` vivant, sa ruine garde le plus vif de ses savoirs (§8.5).
  for (let i = 0; i < n; i++) {
    if (r.traces[i].length === 0 || state.sites[i].founded) continue;
    if (vivants) {
      let garde: TraceSim | undefined;
      for (const x of r.traces[i]) if (SAVOIR[x[0]] && (!garde || x[1] > garde[1])) garde = x;
      if (garde) (r.ruines ??= new Array<[number, number] | null>(n).fill(null))[i] = [garde[0], year];
    }
    r.traces[i] = [];
    relireFacteurs(r, i);
  }
  // V4-344 (§8.6) : une ville refondée sur sa ruine y retrouve ce qu'elle gardait, si elle réunit ce qu'il exige.
  if (vivants && r.ruines) {
    for (let i = 0; i < n; i++) {
      const ruine = r.ruines[i];
      if (!ruine || !state.sites[i].founded) continue;
      const savoir = CLES_DE_TRACES[ruine[0]] as Savoir;
      if (!admiseIci(state, monde, i)(savoir)) continue;
      r.ruines[i] = null;
      if (r.traces[i].some((x) => x[0] === ruine[0])) continue;
      poser(state, i, ruine[0], FORCE_RETROUVEE, year, 0, 1);
      emit({ kind: "knowledge_recovered", year, knowledge: savoir, siteId: monde.siteIds[i], since: ruine[1] }, { kind: "savoir", because: [] });
    }
  }

  // 1. Les crises que l'année a closes, dans l'ordre du journal ; ce que la couche écrit elle-même n'en est pas une.
  // V4-52 : un courant naît en fin d'année, après cette couche ; on y répond l'année suivante.
  for (const evenement of [...journal.slice(t.debutDuJournal), ...schismesDeLAnDernier(state, year, monde)]) {
    if (evenement.kind === "exodus") parLExode(state, evenement, year, graine, monde, t, emit);
    if (vivants) porteursDuJournal(state, monde, t, evenement, year, graine, emit);
    const epreuve = epreuveDe(evenement);
    if (epreuve === null) continue;
    const c = CRISES.indexOf(epreuve.crise);
    /** Par trace choisie, les villes où elle s'installe. */
    const choix = new Map<number, number[]>();
    const repondre = (i: number): number | null => {
      if (i < 0 || !state.sites[i].founded || !eprouver(r, i, c, year)) return null;
      const cle = choisirReponse(epreuve.crise, societeDe(state, monde, i, c), tirage(graine, i, c), admiseIci(state, monde, i));
      r.vecu[i * NC + c] += 1;
      if (cle === null) return null;
      const trace = RANG_DE[cle];
      const nouvelle = !r.traces[i].some((x) => x[0] === trace);
      poser(state, i, trace, 1, year, c, 0);
      surLInstant(state, monde, t, i, cle, year, graine, emit, [idOf(evenement)]);
      // Une réponse que la ville connaissait déjà la ravive, sans rien écrire.
      return nouvelle ? trace : null;
    };
    for (const id of epreuve.villes ?? []) {
      const i = t.indiceDe.get(id) ?? -1;
      const trace = repondre(i);
      if (trace !== null) choix.set(trace, [...(choix.get(trace) ?? []), i]);
    }
    let etat: string | null = null;
    if (epreuve.etat !== undefined) {
      const e = state.states.findIndex((s) => s.id === epreuve.etat);
      const cap = capitaleDe(state, t, e);
      const trace = cap >= 0 && state.politique.maitre[cap] === e ? repondre(cap) : null;
      if (trace !== null) {
        etat = epreuve.etat;
        const villes = [cap];
        if (LOI[trace]) {
          for (let i = 0; i < n; i++) {
            if (i === cap || state.politique.maitre[i] !== e || !state.sites[i].founded || tirage(graine, i, 20 + c) >= LOI_GAGNE) continue;
            poser(state, i, trace, LOI_FORCE, year, c, 0);
            villes.push(i);
          }
        }
        choix.set(trace, villes);
      }
    }
    for (const [trace, villes] of choix) {
      const premiere = r.connues[trace] === 0;
      r.connues[trace] = 1;
      // V4-219 : une abolition est une loi du royaume, que la couche de la servitude écrit elle-même.
      if (CLES_DE_TRACES[trace] === "abolition") continue;
      emit(
        {
          kind: "response",
          year,
          crisis: epreuve.crise,
          trace: CLES_DE_TRACES[trace],
          stateId: etat,
          siteIds: villes.slice(0, VILLES_NOMMEES).map((i) => monde.siteIds[i]),
          siteCount: villes.length,
          first: premiere,
        },
        { kind: "crise", because: [idOf(evenement)] },
      );
    }
  }

  // 2. Tous les cinq ans : les traces s'usent, poussent les mœurs, et voyagent.
  if ((year - state.startYear) % PAS_DES_TRACES === 0) vieillir(state, year, graine, monde, t, emit);
}

/** Les gens d'un exode portent chez leurs hôtes un usage de leur région. */
function parLExode(state: WorldSimState, e: Extract<HistoryEvent, { kind: "exodus" }>, year: number, graine: number, monde: MondeSim, t: TravailReponses, emit: Emit): void {
  const region = monde.regionIds.indexOf(e.regionId);
  if (region < 0) return;
  for (const id of e.toSiteIds) {
    const j = t.indiceDe.get(id) ?? -1;
    if (j < 0 || !state.sites[j].founded || tirage(graine, j, 40) >= PAR_L_EXODE) continue;
    const sources = monde.regionVilles[region].filter((i) => i !== j && state.reponses!.traces[i].length > 0);
    const source = sources[Math.floor(tirage(graine, j, 41) * sources.length)];
    if (source !== undefined) transmettre(state, monde, t, source, j, tirage(graine, j, 42), 0, 1, year, { porteur: "exile", emit, because: [idOf(e)] });
  }
}

/** `i` offre à `j` l'une de ses traces, prise au hasard ; `j` la prend d'autant plus qu'elle va à ses mœurs. */
function transmettre(state: WorldSimState, monde: MondeSim, t: TravailReponses, i: number, j: number, lequel: number, u: number, chance: number, year: number, par?: { porteur: Porteur; emit: Emit; because: readonly string[] }): void {
  const r = state.reponses!;
  const offertes = r.traces[i];
  const x = offertes[Math.floor(lequel * offertes.length)];
  if (x === undefined || x[1] < 0.4 || INTIME[x[0]]) return;
  // Un usage contraire à l'un des siens, bien vivant, ne prend pas.
  for (const y of r.traces[j]) if (y[0] === x[0] || (EXCLUES[x[0]][y[0]] === 1 && y[1] >= x[1])) return;
  let gout = 1;
  if (state.moeurs) for (let a = 0; a < NB_AXES; a++) gout *= borner(1 + MOEURS[x[0]][a] * state.moeurs.villes[j * NB_AXES + a], 0.1, 2);
  if (u >= chance * gout) return;
  // V4-343 : l'art des navires n'entre pas dans une ville sans port. Rien n'est tiré ici : demandé en dernier, car il coûte (V4-233).
  if (monde.savoirs === "alive" && SAVOIR[x[0]] && !admiseIci(state, monde, j)(CLES_DE_TRACES[x[0]]!)) return;
  // V4-344 (§8.4) : le voisinage ne porte que ce que tout le monde ou un métier sait, et le métier à demi-chance ; l'exil porte tout.
  // Lu après le tirage : qui tient le savoir ne se demande que s'il allait passer.
  if (t.detenteur && SAVOIR[x[0]] && par === undefined) {
    const k = detenteurDe(state, t, i, x[0]);
    if (!portePar("voisinage", k) || (k === "trade" && u >= (chance / 2) * gout)) return;
  }
  poser(state, j, x[0], 0.6 * x[1] + 0.2, year, x[3], 1);
  if (par && t.detenteur && SAVOIR[x[0]] && r.traces[j].some((y) => y[0] === x[0]))
    par.emit({ kind: "knowledge_passed", year, knowledge: CLES_DE_TRACES[x[0]] as Savoir, fromSiteId: monde.siteIds[i], siteId: monde.siteIds[j], carrier: par.porteur }, { kind: "savoir", because: [...par.because] });
}

/** Une trace pousse les axes d'une ville, bornés de −1 à 1. */
function pousser(axes: number[], base: number, poussees: readonly (readonly [number, number])[], force: number): void {
  for (let q = 0; q < poussees.length; q++) {
    const a = base + poussees[q][0];
    const v = axes[a] + poussees[q][1] * force;
    axes[a] = v < -1 ? -1 : v > 1 ? 1 : v;
  }
}

function vieillir(state: WorldSimState, year: number, graine: number, monde: MondeSim, t: TravailReponses, emit: Emit): void {
  const r = state.reponses!;
  const n = monde.siteIds.length;
  const p = state.population;
  const m = state.moeurs?.villes;
  const intimes = state.moeurs?.intimes;
  const valeurs = state.moeurs?.valeurs;
  for (let i = 0; i < n; i++) {
    const liste = r.traces[i];
    if (liste.length === 0) continue;
    // V4-344 (§8.5) : le doublement dans une ville dépeuplée repose sur une thèse contestée ; il vaut 1 au réglage `savoirs` vivant.
    const usure = PAS_DES_TRACES * USURE * (t.detenteur === undefined && p.pop[i] < 0.5 * p.popMax[i] ? 2 : 1);
    let oublie = false;
    const oubli = effetDesInstitutions(state, i, "savoirs") * oubliDesSavoirs(state, i);
    // V4-343 : l'écrit garde les autres savoirs de la ville (1 sans lui).
    const ecrit = oubli * r.facteurs[i * PAR_VILLE + RANG_DU_FACTEUR.oubli];
    for (let k = 0; k < liste.length; k++) {
      const x = liste[k];
      // V4-39 : une école garde les savoirs que la ville a appris ; un tribunal de la foi les use.
      x[1] -= SAVOIR[x[0]] ? usure * (x[0] === ECRIT ? oubli : ecrit) : usure;
      if (x[1] < OUBLI) oublie = true;
      if (m) pousser(m, i * NB_AXES, POUSSEES[x[0]], x[1]);
      if (intimes) pousser(intimes, i * NB_INTIMES, POUSSEES_INTIMES[x[0]], x[1]);
      if (valeurs) pousser(valeurs, i * NB_NOUVELLES_VALEURS, POUSSEES_VALEURS[x[0]], x[1]);
    }
    if (oublie) r.traces[i] = liste.filter((x) => x[1] >= OUBLI);
    if (t.detenteur && aSonTour(state, year, i)) sansUsage(state, monde, i, year, emit);
    relireFacteurs(r, i);
  }
  if (t.detenteur) for (let i = 0; i < n; i++) if (state.sites[i].founded && r.traces[i].length > 0 && aSonTour(state, year, i)) ecolesEtTemples(state, monde, t, i, year, graine, emit);
  // Le voyage, ville par ville : une voisine tirée au hasard, puis la capitale. Une ville servie plus tôt dans la passe peut
  // déjà transmettre : une nouvelle va parfois plus loin en cinq ans.
  for (let j = 0; j < n; j++) {
    if (!state.sites[j].founded) continue;
    const voisins = monde.voisins[j];
    if (voisins.length > 0) {
      const v = Math.floor(tirage(graine, j, 50) * voisins.length);
      const i = voisins[v];
      if (r.traces[i].length > 0) {
        const chance = VOYAGE * voisins.length * state.economie.ouverture[j] * (1 / (1 + monde.voisinsKm[j][v] / 50)) * (1 + 0.5 * (m?.[j * NB_AXES + 2] ?? 0));
        transmettre(state, monde, t, i, j, tirage(graine, j, 51), tirage(graine, j, 52), Math.min(0.9, chance), year);
      }
    }
    const e = state.politique.maitre[j] ?? -1;
    if (e < 0 || tirage(graine, j, 53) >= TUTELLE) continue;
    const c = capitaleDe(state, t, e);
    if (c < 0 || c === j) continue;
    const lois = r.traces[c].filter((x) => LOI[x[0]] && x[1] >= 0.4 && !r.traces[j].some((y) => y[0] === x[0]));
    const loi = lois[Math.floor(tirage(graine, j, 54) * lois.length)];
    if (loi) poser(state, j, loi[0], LOI_FORCE * loi[1], year, loi[3], 1);
  }
}

const aSonTour = (state: WorldSimState, year: number, i: number) => ((year - state.startYear) / PAS_DES_TRACES + i) % TOURS_DES_SAVOIRS === 0;

/** V4-344 (§8.5) : un savoir dont ce qu'il exige manque depuis vingt ans ne sert plus, et s'efface, cause écrite. */
function sansUsage(state: WorldSimState, monde: MondeSim, i: number, year: number, emit: Emit): void {
  const r = state.reponses!;
  const depuis = SANS_USAGE.get(state) ?? new Map<number, number>();
  SANS_USAGE.set(state, depuis);
  const admise = admiseIci(state, monde, i);
  const perdus: number[] = [];
  for (const x of r.traces[i]) {
    if (!SAVOIR[x[0]]) continue;
    const cle = i * NT + x[0];
    if (admise(CLES_DE_TRACES[x[0]]!)) {
      depuis.delete(cle);
      continue;
    }
    const debut = depuis.get(cle) ?? year;
    depuis.set(cle, debut);
    if (year - debut >= ANS_SANS_USAGE) perdus.push(x[0]);
  }
  for (const rang of perdus) {
    depuis.delete(i * NT + rang);
    r.traces[i] = r.traces[i].filter((x) => x[0] !== rang);
    emit({ kind: "knowledge_lost", year, knowledge: CLES_DE_TRACES[rang] as Savoir, siteId: monde.siteIds[i], reason: "unused" }, { kind: "savoir", because: [] });
  }
}

/** Les traces d'une ville au présent, la plus vive d'abord. */
export function tracesDeLaVille(state: WorldSimState, i: number): TracePresente[] {
  return [...(state.reponses?.traces[i] ?? [])]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .map(([trace, , since, crise, ailleurs]) => ({ key: CLES_DE_TRACES[trace], since, crisis: CRISES[crise], borrowed: ailleurs === 1 }));
}

/**
 * Pour le réglage (aperçu, banc) : le nombre moyen de traces d'une ville, et
 * la part des traces de deux capitales qu'elles ne partagent pas (0 : les
 * mêmes ; 1 : aucune en commun).
 */
export function divergenceDesReponses(sim: { state: WorldSimState; monde: MondeSim }): { parVille: number; entreCapitales: number; paires: number } {
  const { state, monde } = sim;
  const vivantes = monde.siteIds.map((_, i) => i).filter((i) => state.sites[i].founded);
  const traces = (i: number) => state.reponses?.traces[i] ?? [];
  const t = travailReponses(monde);
  const capitales = state.states.flatMap((s, e) => (s.founded && s.mort === null && capitaleDe(state, t, e) >= 0 ? [capitaleDe(state, t, e)] : []));
  let ecart = 0;
  let paires = 0;
  for (let a = 0; a < capitales.length; a++) {
    for (let b = a + 1; b < capitales.length; b++) {
      const x = new Set(traces(capitales[a]).map((q) => q[0]));
      const y = new Set(traces(capitales[b]).map((q) => q[0]));
      const union = new Set([...x, ...y]).size;
      if (union === 0) continue;
      ecart += 1 - [...x].filter((q) => y.has(q)).length / union;
      paires += 1;
    }
  }
  return { parVille: vivantes.reduce((s, i) => s + traces(i).length, 0) / Math.max(1, vivantes.length), entreCapitales: paires > 0 ? ecart / paires : 0, paires };
}
