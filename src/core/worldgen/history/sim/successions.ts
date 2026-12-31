import { familleDuTrone } from "./vivants";
import type { Decideur } from "../../sieges";
import { enVeutA, garderRancune, oublierLesRancunes, quiPretend, quiRegne } from "./decideurs";
import { CORPS_MAX } from "../../corps";
import { regimeDepuisRangs } from "../../regimeAxes";
import type { CranDeParente } from "../../parente";
import { ELIGIBLES, ELIGIBLES_SELON_LA_FILIATION, eligiblesDesMoeurs, loiDesMoeurs, LOIS_DE_SUCCESSION, RAISONS_DE_CRISE, type LoiDeSuccession, type RaisonDeCrise } from "../../succession";
import { facteurDesAlliances } from "../../intime";
import type { Mores } from "../../moeurs";
import type { TronesDeLHistoire } from "../lineages";
import type { HistoryEvent } from "../simulate";
import * as Co from "./couches";
import type { WorldSimState } from "./etat";
import { eventId, type Cause, type SimEvent } from "./journal";
import { tomber, type TravailGuerres } from "./guerres";
import { AXE_CHOIX, intimeDe, moresAuRang } from "./moeurs";
import type { MondeSim } from "./monde";
import { changerDeMaitre, liensDepuis, type TravailPolitique, peutDisparaitre } from "./politique";
import { fonder } from "./revoltes";
import type { TroneSim } from "./trones";

/**
 * V4-44 (spec §23) — à chaque fin de règne, la loi du royaume dit qui
 * hérite : une régence quand c'est un enfant, une crise quand la règle ne
 * tranche pas, un partage quand les héritiers se divisent les villes, une
 * union quand le trône est vide et qu'un mariage donne un droit au voisin.
 * Chaque fait porte la fin de règne qui l'a causé. La couche `regnes`
 * l'appelle ; rien ne se tire les autres années.
 */

const tirage = Co.tirage;
type Emit = (event: HistoryEvent, cause?: Cause) => void;

/** La part des règnes finis sans héritier ; plus haut quand la moitié des enfants ne peut pas régner. */
const SANS_HERITIER = 0.1;
const SANS_HERITIER_FERME = 0.18;
/** L'héritier ou l'héritière est encore enfant. */
const ENFANT = 0.12;
const REGENCE_MIN = 3;
const REGENCE_ECART = 11;
/** Un partage a au moins deux enfants, six fois sur dix ; ils se divisent alors les villes une fois sur trois. */
const PLUSIEURS = 0.6;
const DIVISION = 0.35;
/** Il faut au moins six villes à partager, et deux à la nouvelle couronne. */
const VILLES_A_PARTAGER = 6;
const PART_MIN = 2;
/** La chance d'une crise quand la règle ne suffit pas, avant la stabilité. */
const CRISE: Record<LoiDeSuccession, number> = { primogeniture: 0.04, partition: 0.12, election: 0.12, designation: 0.1 };
const CRISE_SANS_HERITIER = 0.7;
const CRISE_ANNEES = 6;
/** Une crise ébranle le royaume d'un coup, puis pèse tant qu'elle dure (`trones.ts`, `troubleDeLEtat`). */
const SECOUSSE = 0.15;
/** Une crise sur quatre fait changer la loi. */
const LOI_CHANGEE = 0.25;
/** Un mariage avec une maison voisine et amie. */
const MARIAGE = 0.35;
const MARIAGE_RELATION = 0.15;
const MARIAGE_AMITIE = 0.2;
/** Un mariage donne un droit sur le trône pendant trois générations ; il se réalise huit fois sur dix. */
const DROIT_ANNEES = 80;
const UNION = 0.8;

/** Des mœurs mesurées, pour un monde simulé sans elles. */
const MESUREES: Mores = [0, 0, 0, 0, 0, 0];

function troneDe(state: WorldSimState, e: number, graine: number, t: TravailPolitique, impose: LoiDeSuccession | undefined, filiation?: OutilsDuTrone["filiation"]): TroneSim {
  const trones = state.successions!.trones;
  while (trones.length <= e) trones.push(null);
  const deja = trones[e];
  if (deja) return deja;
  const mores = state.moeurs && t.capitale[e] >= 0 ? moresAuRang(state.moeurs.villes, t.capitale[e]) : MESUREES;
  const neuf: TroneSim = {
    loi: LOIS_DE_SUCCESSION.indexOf(impose ?? loiDesMoeurs(mores, tirage(graine, e, 900))),
    // V4-330 : là où la parenté vit, le trône naît comme les maisons de sa capitale ; il peut s'en écarter ensuite.
    eligibles: ELIGIBLES.indexOf(filiation && t.capitale[e] >= 0 ? ELIGIBLES_SELON_LA_FILIATION[filiation(t.capitale[e])] : eligiblesDesMoeurs(mores, tirage(graine, e, 901))),
    trouble: null,
    mariage: null,
  };
  trones[e] = neuf;
  return neuf;
}

export interface OutilsDuTrone {
  /** V4-330 : par qui passe la maison dans la ville `i` ; absent d'un monde où la parenté est restée simple. */
  filiation?: (i: number) => CranDeParente<"descent">;
  graine: number;
  monde: MondeSim;
  politique: TravailPolitique;
  guerres: TravailGuerres;
  emit: Emit;
  /** Une loi pour tous (tests). */
  loi?: LoiDeSuccession;
}

/** L'année d'un trône qui ne change pas de tête : la loi se tire à la naissance, le trouble finit à son heure. */
export function veillerSurLeTrone(state: WorldSimState, e: number, year: number, o: OutilsDuTrone): void {
  if (!state.successions) return;
  const trone = troneDe(state, e, o.graine, o.politique, o.loi, o.filiation);
  const x = trone.trouble;
  if (x === null || year < x.jusqua) return;
  // Un trouble écrit sans fin (il courait encore au présent) se récrit avec elle.
  if (year >= state.presentYear) o.emit(evenementDuTrouble(state, e, trone, x.jusqua), causeDuTrouble(state, e, x));
  trone.trouble = null;
}

function evenementDuTrouble(state: WorldSimState, e: number, trone: TroneSim, fin: number | null): Extract<HistoryEvent, { kind: "succession" }> {
  const x = trone.trouble!;
  return {
    kind: "succession",
    year: x.depuis,
    endYear: fin,
    stateId: state.states[e].id,
    otherStateId: null,
    outcome: x.genre === 1 ? "crisis" : "regency",
    law: LOIS_DE_SUCCESSION[trone.loi],
    newLaw: null,
    reason: x.raison >= 0 ? RAISONS_DE_CRISE[x.raison] : null,
    siteIds: [],
  };
}

const CAUSE: Record<RaisonDeCrise, "sans_heritier" | "heritiers_rivaux" | "vote_conteste" | "choix_conteste"> = {
  no_heir: "sans_heritier",
  rival_heirs: "heritiers_rivaux",
  disputed_vote: "vote_conteste",
  disputed_choice: "choix_conteste",
};

/** La fin du règne qui a ouvert le trouble : la dernière de cet État. */
function finDuRegne(state: WorldSimState, e: number, year: number): string {
  return eventId("ruler_death", year, `${state.states[e].id}:${state.states[e].reignOrdinal - 1}`);
}

function causeDuTrouble(state: WorldSimState, e: number, x: NonNullable<TroneSim["trouble"]>): Cause {
  const because = [eventId("ruler_death", x.depuis, `${state.states[e].id}:${x.regne}`)];
  return x.genre === 0 ? { kind: "heritier_enfant", because } : { kind: CAUSE[RAISONS_DE_CRISE[x.raison]], because };
}

function ouvrirLeTrouble(state: WorldSimState, e: number, year: number, trone: TroneSim, trouble: NonNullable<TroneSim["trouble"]>, newLaw: LoiDeSuccession | null, o: OutilsDuTrone, signature: { par?: Decideur } = {}): void {
  trone.trouble = trouble;
  const event = evenementDuTrouble(state, e, trone, trouble.jusqua < state.presentYear ? trouble.jusqua : null);
  o.emit({ ...event, newLaw }, { ...causeDuTrouble(state, e, trouble), ...signature });
}

/**
 * Le royaume se divise : la deuxième couronne va dans la plus grande ville
 * hors de la capitale, et prend les villes plus proches d'elle. Rend `false`
 * quand il n'y a pas de quoi partager.
 */
function partager(state: WorldSimState, e: number, year: number, trone: TroneSim, o: OutilsDuTrone): boolean {
  const { monde, politique: tp } = o;
  // Dans la fenêtre de convergence, la carte reprend la main : plus de couronne neuve.
  if (year >= tp.convergence) return false;
  const capitale = tp.capitale[e];
  const siennes: number[] = [];
  for (let i = 0; i < monde.siteIds.length; i++) if (state.politique.maitre[i] === e && state.sites[i].founded) siennes.push(i);
  if (capitale < 0 || siennes.length < VILLES_A_PARTAGER) return false;
  const pop = state.population.pop;
  const siege = siennes.filter((i) => i !== capitale).reduce((a, b) => (pop[b] > pop[a] ? b : a));
  const deLaCapitale = liensDepuis(monde, [capitale]);
  const duSiege = liensDepuis(monde, [siege]);
  const part = siennes.filter((i) => i !== capitale && duSiege[i] >= 0 && (deLaCapitale[i] < 0 || duSiege[i] < deLaCapitale[i]));
  if (part.length < PART_MIN) return false;
  const because = [finDuRegne(state, e, year)];
  const id = state.states[e].id;
  const partage = eventId("succession", year, `${id}:partition`);
  const neuf = fonder(state, part, e, year, { kind: "partage", because: [partage] }, monde, tp, o.guerres, o.emit);
  o.emit(
    { kind: "succession", year, endYear: null, stateId: id, otherStateId: state.states[neuf].id, outcome: "partition", law: LOIS_DE_SUCCESSION[trone.loi], newLaw: null, reason: null, siteIds: part.slice(0, 20).map((i) => monde.siteIds[i]) },
    { kind: "partage", because },
  );
  // La couronne neuve garde la loi de la famille.
  const trones = state.successions!.trones;
  while (trones.length <= neuf) trones.push(null);
  trones[neuf] = { loi: trone.loi, eligibles: trone.eligibles, trouble: null, mariage: null };
  return true;
}

/** Le trône vide revient au voisin qu'un mariage y a lié : une seule couronne, ou une couronne sous l'autre. */
function unir(state: WorldSimState, e: number, year: number, trone: TroneSim, o: OutilsDuTrone): boolean {
  const { politique: tp } = o;
  const m = trone.mariage;
  if (m === null || year - m.annee > DROIT_ANNEES || year >= tp.convergence) return false;
  const b = m.etat;
  const g = state.guerres;
  if (!state.states[b]?.founded || state.politique.relation[e][b] < 0 || g.suzerain[e] === b || g.suzerain[b] === e) return false;
  if (tirage(o.graine, e, 906) >= UNION) return false;
  // Un État de la carte doit vivre encore au présent : c'est l'autre qui se fond en lui, ou il garde sa couronne sous celle du voisin.
  const [garde, fondu] = peutDisparaitre(state, e, tp) ? [b, e] : peutDisparaitre(state, b, tp) ? [e, b] : [b, -1];
  const mariage = eventId("succession", m.annee, `${[state.states[e].id, state.states[b].id].sort()[0]}:marriage`);
  o.emit(
    { kind: "succession", year, endYear: null, stateId: state.states[e].id, otherStateId: state.states[b].id, outcome: "union", law: LOIS_DE_SUCCESSION[trone.loi], newLaw: null, reason: "no_heir", siteIds: [] },
    { kind: "mariage", because: [mariage, finDuRegne(state, e, year)] },
  );
  // V4-279 (§3.4) : un seul trône, deux lois ; les deux pays ne se fondent qu'après deux règnes (`ligues.ts`).
  const unis = state.diplomatie !== undefined && state.diplomatie.corps.length < CORPS_MAX && !g.suzerain.includes(e) && g.suzerain[b] < 0 && tp.capitale[b] >= 0 && tp.capitale[e] >= 0;
  if (unis) state.diplomatie!.corps.push({ id: eventId("succession", year, `${state.states[e].id}:union`), genre: "union", siege: tp.capitale[b], depuis: year, maisons: [tp.capitale[b], tp.capitale[e]], foi: -1, etat: -1, membres: [b, e], regne: state.states[b].reignOrdinal });
  if (unis || fondu < 0) {
    g.suzerain[e] = b;
    g.vassalDepuis[e] = year;
    return true;
  }
  const maitre = state.politique.maitre;
  for (let i = 0; i < maitre.length; i++) if (maitre[i] === fondu && state.sites[i].founded) changerDeMaitre(state, i, garde, year, tp);
  const union = eventId("succession", year, `${state.states[e].id}:union`);
  tomber(state, fondu, year, "union", { kind: "mariage", because: [union] }, o.monde, tp, o.guerres, o.emit);
  return true;
}

/** Une succession sans histoire : la famille se lie parfois à une maison voisine et amie. */
function marier(state: WorldSimState, e: number, year: number, trone: TroneSim, o: OutilsDuTrone): void {
  // V4-49 : là où l'on arrange les unions, la famille cherche plus volontiers une alliance.
  const qui = quiRegne(state, o.monde, "marry", e, o.politique.capitale[e], year);
  if (!qui.veut(MARIAGE * facteurDesAlliances(intimeDe(state, o.politique.capitale[e], AXE_CHOIX)), tirage(o.graine, e, 907))) return;
  const S = state.states.length;
  const relation = state.politique.relation;
  let b = -1;
  let mieux = 0;
  for (let x = 0; x < S; x++) {
    if (x === e || !state.states[x].founded || o.politique.voisin[e * S + x] !== 1 || relation[e][x] < MARIAGE_RELATION || enVeutA(state, e, x)) continue;
    const note = relation[e][x] * (0.5 + tirage(o.graine, e, 1_000 + x));
    if (note > mieux) {
      mieux = note;
      b = x;
    }
  }
  if (b < 0) return;
  // V4-268 : une maison qui en veut à l'autre refuse, et l'offense se garde.
  if (enVeutA(state, b, e)) return garderRancune(state, e, b, year, finDuRegne(state, e, year));
  const autre = troneDe(state, b, o.graine, o.politique, o.loi, o.filiation);
  // Deux règnes finis la même année : une maison ne se lie qu'une fois l'an, sinon la frise dirait deux fois le même mariage.
  if (trone.mariage?.annee === year || autre.mariage?.annee === year) return;
  trone.mariage = { etat: b, annee: year };
  autre.mariage = { etat: e, annee: year };
  relation[e][b] = relation[b][e] = Math.min(1, relation[e][b] + MARIAGE_AMITIE);
  const [x, y] = [e, b].sort((p, q) => (state.states[p].id < state.states[q].id ? -1 : 1));
  o.emit({ kind: "succession", year, endYear: null, stateId: state.states[x].id, otherStateId: state.states[y].id, outcome: "marriage", law: LOIS_DE_SUCCESSION[trone.loi], newLaw: null, reason: null, siteIds: [] }, { kind: "avenement", because: [finDuRegne(state, e, year)], ...qui.signer() });
}

/** V4-277 (`specs/societes.md` §2.4) — ses crises de succession sont une fois et demie plus fréquentes. */
const UNE_MAIN_SEULE = 1.5;

/** Le règne de l'État `e` vient de finir (`reignOrdinal` compte déjà le suivant) : ce que sa loi en fait. */
export function succeder(state: WorldSimState, e: number, year: number, o: OutilsDuTrone): void {
  if (!state.successions) return;
  const trone = troneDe(state, e, o.graine, o.politique, o.loi, o.filiation);
  const loi = LOIS_DE_SUCCESSION[trone.loi];
  const u = (rang: number) => tirage(o.graine, e, rang);
  // V4-277 : une main seule n'a personne pour tenir le trône vide.
  const rangs = state.regimes?.axes[e];
  const regime = rangs ? regimeDepuisRangs(rangs) : null;
  const fragile = (1.6 - state.states[e].stabilite) * (regime?.lawmaker === "one" && regime.powers === "one" ? UNE_MAIN_SEULE : 1);

  // V4-268 : qui dispute le trône fait la crise plus ou moins probable.
  const pretend = quiPretend(state, o.monde, e, o.politique.capitale[e], year);
  // La mort de qui régnait est le fait qui fonde sa prétention.
  const dispute = (chance: number, rang: number): boolean => pretend.veut(chance * fragile, u(rang), [finDuRegne(state, e, year)]);
  const famille = familleDuTrone(state, o.monde.personnes?.present, e, year);
  const crise = (raison: RaisonDeCrise): void => {
    let newLaw: LoiDeSuccession | null = null;
    if (o.loi === undefined && u(908) < LOI_CHANGEE) {
      const mores = state.moeurs && o.politique.capitale[e] >= 0 ? moresAuRang(state.moeurs.villes, o.politique.capitale[e]) : MESUREES;
      const autre = loiDesMoeurs(mores, u(909));
      if (autre !== loi) newLaw = autre;
    }
    state.states[e].stabilite = Math.max(0, state.states[e].stabilite - SECOUSSE);
    state.states[e].causeStabilite = "succession";
    ouvrirLeTrouble(state, e, year, trone, { genre: 1, depuis: year, jusqua: year + 1 + Math.floor(u(910) * CRISE_ANNEES), raison: RAISONS_DE_CRISE.indexOf(raison), regne: state.states[e].reignOrdinal - 1 }, newLaw, o, pretend.signer());
    // V4-268 : la maison qui prend un trône disputé ne porte pas les rancunes de l'autre.
    oublierLesRancunes(state, e);
    if (newLaw !== null) trone.loi = LOIS_DE_SUCCESSION.indexOf(newLaw);
  };

  // Un règne qui finit pendant une régence ou une crise l'emporte avec lui.
  if (trone.trouble) {
    trone.trouble.jusqua = Math.min(trone.trouble.jusqua, year);
    veillerSurLeTrone(state, e, year, o);
  }

  // Un pouvoir qui ne tenait qu'à une personne ne lui survit jamais sans crise.
  if (regime?.legitimacy_source === "person") return crise(loi === "election" ? "disputed_vote" : loi === "designation" ? "disputed_choice" : "rival_heirs");
  if (loi === "election" || loi === "designation") {
    if (dispute(CRISE[loi], 902)) return crise(loi === "election" ? "disputed_vote" : "disputed_choice");
    return marier(state, e, year, trone, o);
  }
  // V4-364 : près du personnage, l'héritage est une personne qui vit, ou qui n'est jamais née.
  if (famille ? !famille.heritier : u(903) < (ELIGIBLES[trone.eligibles] === "all" ? SANS_HERITIER : SANS_HERITIER_FERME)) {
    if (unir(state, e, year, trone, o)) return;
    if (dispute(CRISE_SANS_HERITIER, 904)) return crise("no_heir");
    return;
  }
  if (loi === "partition" && u(905) < PLUSIEURS) {
    if (u(911) < DIVISION && partager(state, e, year, trone, o)) return;
    if (dispute(CRISE.partition, 902)) return crise("rival_heirs");
  } else if (loi === "primogeniture" && dispute(CRISE.primogeniture, 902)) return crise("rival_heirs");
  if (famille ? famille.mineur : u(912) < ENFANT) {
    return ouvrirLeTrouble(state, e, year, trone, { genre: 0, depuis: year, jusqua: year + REGENCE_MIN + Math.floor(u(913) * REGENCE_ECART), raison: -1, regne: state.states[e].reignOrdinal - 1 }, null, o);
  }
  marier(state, e, year, trone, o);
}

/**
 * Ce que les lignées lisent (`lineages.ts`) : la loi d'un trône à une date,
 * remontée depuis celle du présent par les crises qui l'ont changée, et les
 * années où une crise s'est ouverte.
 */
export function tronesDeLHistoire(sim: { state: WorldSimState; journal: readonly SimEvent[] }): TronesDeLHistoire {
  const crises = new Map<string, Extract<SimEvent, { kind: "succession" }>[]>();
  for (const x of sim.journal) if (x.kind === "succession" && x.outcome === "crisis") crises.set(x.stateId, [...(crises.get(x.stateId) ?? []), x]);
  const rang = new Map(sim.state.states.map((s, e) => [s.id, e]));
  return {
    loi: (stateId, year) => {
      const change = crises.get(stateId)?.find((x) => x.newLaw !== null && x.year >= year);
      return change?.law ?? LOIS_DE_SUCCESSION[sim.state.successions?.trones[rang.get(stateId) ?? -1]?.loi ?? 0];
    },
    crise: (stateId, year) => crises.get(stateId)?.some((x) => x.year === year) ?? false,
  };
}

/** La loi de chaque État qui vit. */
export function loisDesTrones(state: WorldSimState): Map<string, LoiDeSuccession> {
  return new Map(state.states.flatMap((s, e) => {
    const trone = state.successions?.trones[e];
    return s.founded && trone ? [[s.id, LOIS_DE_SUCCESSION[trone.loi]] as const] : [];
  }));
}
