import { duCercle, garderRancune, quiPersecute } from "./decideurs";
import { NB_AXES as NOMBRE_D_AXES } from "../../moeurs";
import { CLES_DE_TRACES } from "../../reponses";
import { FORMES_DE_MARQUE, MARQUES_MAX, type FormeDeMarque } from "../../violence";
import type { HistoryEvent } from "../simulate";
import { tirage } from "./couches";
import type { GuerreSim, WorldSimState } from "./etat";
import { eventId, idOf, type Cause, type SimEvent } from "./journal";
import { oubliDeLaVille } from "./longevite";
import { usagesCommuns } from "./maisons";
import type { MondeSim } from "./monde";
import { mortsSousGarde } from "./puissances";
import { GENERATION, partir } from "./reponses";
import { interditVise } from "./silence";

const NB_AXES = NOMBRE_D_AXES;

/**
 * V4-50 (spec §24) — la couche des violences : ce que la guerre, la peur et le
 * pouvoir font aux gens d'une ville, au-delà des pertes d'une bataille.
 *
 * - **Le sac** : une ville prise au siège est pillée, d'autant plus souvent que
 *   le vainqueur est belliqueux, qu'une rancune l'anime et que la ville a tenu.
 * - **Le massacre** : là où une minorité est déjà persécutée ou accusée, le
 *   malheur suivant se paie sur elle.
 * - **La purge** : un pouvoir sans partage qui a tremblé (une ville soulevée,
 *   un trône disputé) fait taire sa capitale.
 *
 * Aucune n'arrive par un dé seul : chacune a sa cause au journal, d'une autre
 * couche. Chacune laisse une marque sur la ville, que le temps efface en
 * générations, et le sac une rancune à l'État vaincu.
 *
 * Tirages : la graine de la couche (`tirage`). L'état se sérialise tel quel.
 */

/** Une marque sur une ville : année, rang dans `FORMES_DE_MARQUE`, force (0 à 1), l'État qui l'a faite et le peuple visé (indices, −1 : aucun). */
export type MarqueSim = [number, number, number, number, number];

export interface ViolencesSim {
  marques: MarqueSim[][];
}

export const violencesInitiales = (monde: MondeSim): ViolencesSim => ({ marques: monde.siteIds.map(() => []) });

/** Le sac d'une ville prise : la chance de base, et ce qu'y ajoutent la force, les murailles qui ont tenu, un peuple étranger. */
const SAC_BASE = 0.3;
const SAC_FORCE = 0.7;
const SAC_RANCUNE = 0.25;
const SAC_MURAILLES = 1.4;
const SAC_ETRANGER = 1.3;
const SAC_MAX = 0.85;
const SAC_EPARGNE = 0.25;
/** Il tue de 4 à 16 % des gens, en chasse de 5 à 15 %, et emporte la moitié de la richesse. */
const SAC_MORTS: readonly [number, number] = [0.04, 0.12];
const SAC_FUITE: readonly [number, number] = [0.05, 0.1];
const SAC_RICHESSE = 0.5;
/** Il se paie : une rancune entre celle d'une ville perdue et celle d'une capitale. */
const RANCUNE_DU_SAC = 2;

/** Le massacre : la chance quand la loi persécute déjà, ou quand on y cherche seulement un coupable ; il faut une minorité, et un malheur. */
const MASSACRE_LOI = 0.2;
const MASSACRE_RUMEUR = 0.07;
const TRACE_VIVE = 0.4;
const MINORITE_MIN = 0.03;
/** Il tue de 5 à 25 % de la minorité ; la moitié de ceux qui restent s'en vont. */
const MASSACRE_MORTS: readonly [number, number] = [0.05, 0.2];
const MASSACRE_FUITE = 0.5;

/** La purge : la chance sous un pouvoir sans partage, ou dans une société d'autorité ; peu de morts, beaucoup de peur. */
const PURGE_POUVOIR = 0.35;
const PURGE_MOEURS = 0.12;
const PURGE_AUTORITE = -0.3;
const PURGE_MORTS: readonly [number, number] = [0.002, 0.008];
const PURGE_RICHESSE = 0.05;

/** Une marque perd 4 millièmes de force par an et s'oublie sous 0,2 : le sac d'une ville se sent quatre ou cinq générations. */
const PAS_DES_MARQUES = 10;
const USURE = 0.004;
const OUBLI = 0.2;
/** Une ville marquée se ferme un peu : ce que ses mœurs perdent d'ouverture par an, à pleine force. */
const REPLI = 0.0015;
const AXE_LIBERTE = 1;
const AXE_OUVERTURE = 2;
const AXE_FORCE = 5;

const RANG_DE_TRACE = Object.fromEntries(CLES_DE_TRACES.map((k, r) => [k, r])) as Record<(typeof CLES_DE_TRACES)[number], number>;

export interface TravailViolences {
  indiceDe: Map<string, number>;
  /** Le début de l'année dans le journal, comme pour les réponses. */
  debutDuJournal: number;
}

export const travailViolences = (monde: MondeSim): TravailViolences => ({ indiceDe: new Map(monde.siteIds.map((id, i) => [id, i])), debutDuJournal: 0 });

type Emit = (event: HistoryEvent, cause?: Cause) => void;

const entre = ([min, ecart]: readonly [number, number], u: number) => min + ecart * u;
const moeursDe = (state: WorldSimState, i: number, axe: number) => (i < 0 ? 0 : (state.moeurs?.villes[i * NB_AXES + axe] ?? 0));

/** La chance qu'une ville prise soit mise à sac (pur). */
export function chanceDuSac(p: { force: number; rancune: number; murailles: boolean; etranger: boolean }): number {
  const c = SAC_BASE * Math.max(0.2, 1 + SAC_FORCE * p.force) * (1 + Math.min(1.5, SAC_RANCUNE * p.rancune)) * (p.murailles ? SAC_MURAILLES : 1) * (p.etranger ? SAC_ETRANGER : 1);
  return Math.min(SAC_MAX, c);
}

/** La chance qu'un malheur tourne au massacre d'une minorité, là où elle est déjà désignée (pur). */
export function chanceDuMassacre(p: { persecution: boolean; accusation: boolean; ouverture: number }): number {
  return (p.persecution ? MASSACRE_LOI : p.accusation ? MASSACRE_RUMEUR : 0) * Math.max(0.2, 1 - 0.6 * p.ouverture);
}

/** La chance qu'un pouvoir qui a tremblé purge sa capitale (pur). */
export function chanceDeLaPurge(p: { pouvoirSansPartage: boolean; liberte: number }): number {
  return p.pouvoirSansPartage ? PURGE_POUVOIR : p.liberte <= PURGE_AUTORITE ? PURGE_MOEURS : 0;
}

/** Écrit une marque sur la ville `i` ; la plus légère s'en va au-delà du plafond. */
export function marquer(state: WorldSimState, i: number, year: number, forme: FormeDeMarque, force: number, auteur: number, peuple: number): void {
  const liste = state.violences!.marques[i];
  liste.push([year, FORMES_DE_MARQUE.indexOf(forme), Math.min(1, force), auteur, peuple]);
  if (liste.length <= MARQUES_MAX) return;
  let faible = 0;
  for (let q = 1; q < liste.length - 1; q++) if (liste[q][2] < liste[faible][2]) faible = q;
  liste.splice(faible, 1);
}

function traceVive(state: WorldSimState, i: number, cle: (typeof CLES_DE_TRACES)[number], year: number): boolean {
  return state.reponses?.traces[i].some((x) => x[0] === RANG_DE_TRACE[cle] && x[1] >= TRACE_VIVE && x[2] < year) === true;
}

/** Une ville prise : qui la tient, à qui, et dans quelle guerre (`null` : inconnue). */
interface Prise {
  i: number;
  preneur: number;
  vaincu: number;
  guerre: string | null;
}

/** Les villes prises dans l'année et tenues par le preneur : à la guerre encore ouverte, ou cédées à la paix de l'année. */
function prisesDeLAnnee(state: WorldSimState, year: number, t: TravailViolences, journal: readonly SimEvent[]): Prise[] {
  const id = (w: GuerreSim) => eventId("war", w.debut, [w.chefs[0], ...w.allies[0], w.chefs[1], ...w.allies[1]].map((e) => state.states[e].id).join("+"));
  const out: Prise[] = state.guerres.enCours.flatMap((w) =>
    w.occupees.flatMap((i, k) => (w.prisesEn[k] === year && state.guerres.occupeePar[i] >= 0 ? [{ i, preneur: state.guerres.occupeePar[i], vaincu: state.politique.maitre[i], guerre: id(w) }] : [])),
  );
  const rang = (etat: string) => state.states.findIndex((s) => s.id === etat);
  for (let q = t.debutDuJournal; q < journal.length; q++) {
    const e = journal[q];
    if (e.kind !== "town_taken" || e.year !== year) continue;
    const paix = journal.slice(q).find((x) => x.kind === "war_end" && x.siteIds.includes(e.siteId));
    const cause = paix?.cause;
    out.push({ i: t.indiceDe.get(e.siteId) ?? -1, preneur: rang(e.toStateId), vaincu: rang(e.fromStateId), guerre: (cause && "because" in cause ? cause.because[0] : undefined) ?? null });
  }
  return out;
}

function sacs(state: WorldSimState, year: number, graine: number, monde: MondeSim, murailles: Uint8Array, t: TravailViolences, journal: readonly SimEvent[], emit: Emit): void {
  const p = state.population;
  for (const { i, preneur, vaincu, guerre } of prisesDeLAnnee(state, year, t, journal)) {
    if (i < 0 || preneur < 0 || guerre === null || !state.sites[i].founded) continue;
    const chef = state.states[preneur];
    const capitale = t.indiceDe.get(chef.capitales[chef.capitales.length - 1]?.[1] ?? chef.capitalSiteId) ?? -1;
    const rancunes = state.guerres.rancunes[preneur].filter((r) => r.contre === vaincu);
    const rancune = rancunes.reduce((s, r) => s + r.poids, 0);
    const premier = premierPeuple(state, i);
    const chance = chanceDuSac({
      force: moeursDe(state, capitale, AXE_FORCE),
      rancune,
      murailles: murailles[i] === 1,
      etranger: premier < monde.peupleIds.length && chef.cultureId !== null && monde.peupleIds[premier] !== chef.cultureId,
    });
    // V4-279 (§3.6) : sous une trêve des dieux ou un congrès, on épargne une ville qui s'est rendue.
    if (tirage(graine, i, 0) >= (usagesCommuns(state, preneur, vaincu) ? SAC_EPARGNE : 1) * chance) continue;
    const morts = entre(SAC_MORTS, tirage(graine, i, 1)) * mortsSousGarde(state, i);
    const avant = p.pop[i];
    p.pop[i] *= 1 - morts;
    const refuge = partir(state, monde, i, entre(SAC_FUITE, tirage(graine, i, 2)), false);
    state.economie.richesse[i] *= 1 - SAC_RICHESSE;
    marquer(state, i, year, "sack", 0.6 + 2.5 * morts, preneur, -1);
    const sac: Extract<HistoryEvent, { kind: "violence" }> = { kind: "violence", year, form: "sack", siteId: monde.siteIds[i], stateId: chef.id, peopleId: null, deaths: Math.round(avant * morts), fled: Math.max(0, Math.round(avant * (1 - morts) - p.pop[i])), toSiteId: monde.siteIds[refuge] ?? null };
    if (vaincu >= 0) state.guerres.rancunes[vaincu].push({ contre: preneur, ville: i, poids: RANCUNE_DU_SAC, source: idOf(sac) });
    // V4-268 : dans une capitale mise à sac, le trône a perdu des siens.
    if (vaincu >= 0 && state.states[vaincu].capitales.some((c) => c[1] === monde.siteIds[i])) garderRancune(state, vaincu, preneur, year, idOf(sac));
    // La vieille rancune qui a pesé se dit aussi : c'est elle qui fait d'une prise un sac.
    emit(sac, { kind: "guerre", because: [guerre, ...(rancune >= 1 ? [rancunes[rancunes.length - 1].source] : [])] });
  }
}

function premierPeuple(state: WorldSimState, i: number): number {
  const { parts, nbParts: K } = state.population;
  let premier = 0;
  for (let k = 1; k < K; k++) if (parts[i * K + k] > parts[i * K + premier]) premier = k;
  return premier;
}

/** Les villes où un malheur de l'année cherche ses coupables. */
function malheurDe(e: SimEvent): readonly string[] {
  return e.kind === "famine" || e.kind === "epidemic" || e.kind === "drought" || e.kind === "locusts" ? e.siteIds : e.kind === "fire" ? [e.siteId] : [];
}

function massacres(state: WorldSimState, year: number, graine: number, monde: MondeSim, t: TravailViolences, e: SimEvent, emit: Emit): void {
  const p = state.population;
  const K = p.nbParts;
  for (const id of malheurDe(e)) {
    const i = t.indiceDe.get(id) ?? -1;
    if (i < 0 || !state.sites[i].founded) continue;
    const persecution = traceVive(state, i, "persecution", year);
    const accusation = persecution || traceVive(state, i, "scapegoats", year);
    if (!accusation) continue;
    const massacre = FORMES_DE_MARQUE.indexOf("massacre");
    if (state.violences!.marques[i].some((m) => m[1] === massacre && year - m[0] < GENERATION)) continue;
    const u = tirage(graine, i, 10);
    const chance = chanceDuMassacre({ persecution, accusation, ouverture: moeursDe(state, i, AXE_OUVERTURE) });
    if (!duCercle(monde, state.politique.maitre[i]) && u >= chance * (monde.personnes ? 2 : 1)) continue;
    // La minorité visée : la plus nombreuse après le premier peuple.
    const premier = premierPeuple(state, i);
    let visee = -1;
    for (let k = 0; k < K; k++) if (k !== premier && (visee < 0 || p.parts[i * K + k] > p.parts[i * K + visee])) visee = k;
    // V4-268 : quelqu'un laisse faire, ou montre du doigt.
    const maitre = state.politique.maitre[i];
    const qui = quiPersecute(state, monde, maitre, maitre < 0 ? -1 : (t.indiceDe.get(state.states[maitre].capitales.at(-1)?.[1] ?? "") ?? -1), i, year, monde.peupleIds[visee] ?? null);
    const part = visee < 0 ? 0 : p.parts[i * K + visee];
    if (part < MINORITE_MIN || !qui.veut(chance, u, [idOf(e)])) continue;
    const tues = part * entre(MASSACRE_MORTS, tirage(graine, i, 11));
    const avant = p.pop[i];
    p.pop[i] *= 1 - tues;
    for (let k = 0; k < K; k++) p.parts[i * K + k] = (p.parts[i * K + k] - (k === visee ? tues : 0)) / (1 - tues);
    const refuge = partir(state, monde, i, MASSACRE_FUITE, true);
    marquer(state, i, year, "massacre", 0.6 + 3 * tues, -1, visee < monde.peupleIds.length ? visee : -1);
    const ban = interditVise(state, i, `people:${monde.peupleIds[visee]}`);
    emit(
      { ...(ban ? { ban } : {}), kind: "violence", year, form: "massacre", siteId: id, stateId: null, peopleId: monde.peupleIds[visee] ?? null, deaths: Math.round(avant * tues), fled: Math.max(0, Math.round(avant * (1 - tues) - p.pop[i])), toSiteId: monde.siteIds[refuge] ?? null },
      { kind: "peur", because: [idOf(e)], ...qui.signer() },
    );
  }
}

/** L'État dont le pouvoir vient de trembler, ou `null`. */
function pouvoirQuiTremble(e: SimEvent): string | null {
  if (e.kind === "uprising" || e.kind === "independence") return e.fromStateId;
  if (e.kind === "state_birth") return e.fromStateId;
  return e.kind === "succession" && e.outcome === "crisis" ? e.stateId : null;
}

function purge(state: WorldSimState, year: number, graine: number, monde: MondeSim, t: TravailViolences, e: SimEvent, faites: Set<number>, emit: Emit): void {
  const etat = pouvoirQuiTremble(e);
  const x = etat === null ? -1 : state.states.findIndex((s) => s.id === etat);
  if (x < 0 || faites.has(x) || !state.states[x].founded || state.states[x].mort !== null) return;
  const s = state.states[x];
  const i = t.indiceDe.get(s.capitales[s.capitales.length - 1]?.[1] ?? s.capitalSiteId) ?? -1;
  if (i < 0 || !state.sites[i].founded || state.politique.maitre[i] !== x) return;
  const forme = FORMES_DE_MARQUE.indexOf("purge");
  if (state.violences!.marques[i].some((m) => m[1] === forme && year - m[0] < GENERATION)) return;
  const qui = quiPersecute(state, monde, x, i, i, year);
  if (!qui.veut(chanceDeLaPurge({ pouvoirSansPartage: traceVive(state, i, "strong_rule", year), liberte: moeursDe(state, i, AXE_LIBERTE) }), tirage(graine, i, 20), [idOf(e)])) return;
  faites.add(x);
  const morts = entre(PURGE_MORTS, tirage(graine, i, 21));
  const avant = state.population.pop[i];
  state.population.pop[i] *= 1 - morts;
  state.economie.richesse[i] *= 1 - PURGE_RICHESSE;
  marquer(state, i, year, "purge", 0.5, x, -1);
  const ban = interditVise(state, i, "dissent:power");
  emit({ ...(ban ? { ban } : {}), kind: "violence", year, form: "purge", siteId: monde.siteIds[i], stateId: s.id, peopleId: null, deaths: Math.round(avant * morts), fled: 0, toSiteId: null }, { kind: "pouvoir", because: [idOf(e)], ...qui.signer() });
}

export function stepViolences(state: WorldSimState, year: number, graine: number, monde: MondeSim, murailles: Uint8Array, t: TravailViolences, journal: readonly SimEvent[], emit: Emit): void {
  const v = state.violences;
  if (v === undefined) return;
  sacs(state, year, graine, monde, murailles, t, journal, emit);
  const fin = journal.length;
  const purges = new Set<number>();
  for (let q = t.debutDuJournal; q < fin; q++) {
    massacres(state, year, graine, monde, t, journal[q], emit);
    purge(state, year, graine, monde, t, journal[q], purges, emit);
  }
  if ((year - state.startYear) % PAS_DES_MARQUES !== 0) return;
  for (let i = 0; i < v.marques.length; i++) {
    const liste = v.marques[i];
    if (liste.length === 0) continue;
    // Une ville désertée emporte sa mémoire ; des peuples qui vivent longtemps s'en souviennent plus longtemps.
    if (!state.sites[i].founded) {
      v.marques[i] = [];
      continue;
    }
    const usure = PAS_DES_MARQUES * USURE * oubliDeLaVille(state, monde, i);
    let force = 0;
    for (const m of liste) {
      m[2] -= usure;
      force = Math.max(force, m[2]);
    }
    v.marques[i] = liste.filter((m) => m[2] >= OUBLI);
    if (state.moeurs && force > 0) state.moeurs.villes[i * NB_AXES + AXE_OUVERTURE] = Math.max(-1, state.moeurs.villes[i * NB_AXES + AXE_OUVERTURE] - PAS_DES_MARQUES * REPLI * force);
  }
}

/** Les marques d'une ville au présent, la plus vive d'abord. */
export function marquesDeLaVille(state: WorldSimState, i: number): MarqueSim[] {
  return [...(state.violences?.marques[i] ?? [])].sort((a, b) => b[2] - a[2] || b[0] - a[0]);
}
