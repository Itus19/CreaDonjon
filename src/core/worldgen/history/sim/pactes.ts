import type { Decideur } from "../../sieges";
import type { FamilleNegociee, Paiement } from "../../approvisionnement";
import { ROUTES_OUVERTES, type FinDePacte, type GenreDePacte } from "../../pactes";
import type { HistorySummary } from "../../../schemas/blocks/historySummary";
import type { HistoryEvent } from "../simulate";
import type { CorpsSim } from "./corps";
import { tirage } from "./couches";
import type { WorldSimState } from "./etat";
import { eventId, type Cause } from "./journal";
import { parjureDepuis, uneSeuleCouronne } from "./maisons";
import type { MondeSim } from "./monde";

/**
 * V4-279 (`specs/societes.md` §3.2) — les pactes vivants, gardés dans l'état,
 * et ce que les autres couches y lisent. Leur naissance et leur fin ordinaire
 * sont dans `diplomatie.ts` ; les guerres y lisent qui défend qui, et disent
 * qui n'est pas venu.
 */

type Emit = (event: HistoryEvent, cause?: Cause) => void;

/** Ceux que l'état garde : la tutelle et le mariage vivent déjà ailleurs, le rachat des captifs se fait le jour même. */
export type GenreGarde = Exclude<GenreDePacte, "marriage" | "tutelage" | "ransom">;

export interface PacteSim {
  /** L'événement de sa signature : la cause de tout ce qui en découle. */
  id: string;
  genre: GenreGarde;
  /** Les États, par indice ; qui a signé d'abord, puis qui s'est joint. D'un accord d'approvisionnement : qui achète, puis qui livre. */
  membres: number[];
  /** L'ennemi commun ; −1 : le pacte n'est contre personne. */
  contre: number;
  depuis: number;
  /** L'année où il finit de lui-même. */
  jusqua?: number;
  /** §3.10 — l'État dans la capitale de qui le MJ l'a écrit : il ne finit pas de lui-même. */
  ecrit?: number;
  /** §3.7 — d'un accord d'approvisionnement seulement. */
  convoi?: ConvoiSim;
}

export interface ConvoiSim {
  famille: FamilleNegociee;
  /** Les villes traversées, par indice : de la capitale servie à la ville qui livre. */
  route: number[];
  paiement: Paiement;
  /** Ce que l'acheteur paie, en années de sa recette, par an. */
  prix: number;
  /** Années de suite sans payer. */
  impaye: number;
}

/** Un accord rompu depuis peu : à la capitale qu'il servait, on dit encore pourquoi l'étal est vide. */
export interface RuptureDeConvoi {
  famille: FamilleNegociee;
  acheteur: number;
  vendeur: number;
  raison: FinDePacte;
  annee: number;
  route: number[];
  /** Le rang du lien coupé dans la route (−1 : aucun), et la bande qui le tient. */
  lien: number;
  bande: string | null;
}

export interface DiplomatieSim {
  pactes: PacteSim[];
  ruptures: RuptureDeConvoi[];
  /** §3.8 — qui a trahi sa parole, et quand pour la dernière fois : `[État, année]`. */
  parjures: [number, number][];
  /** §3.5 — les corps qui ne sont d'aucun État (`corps.ts`). */
  corps: CorpsSim[];
}

export const diplomatieInitiale = (): DiplomatieSim => ({ pactes: [], ruptures: [], parjures: [], corps: [] });

/** Le pacte de défense de l'État `e` ; un seul à la fois. */
export const defenseDe = (state: WorldSimState, e: number): PacteSim | undefined => state.diplomatie?.pactes.find((p) => p.genre === "defence" && p.membres.includes(e));

const entre = (p: PacteSim, a: number, b: number) => p.membres.includes(a) && p.membres.includes(b);
export const pacteEntre = (state: WorldSimState, genre: GenreGarde, a: number, b: number): PacteSim | undefined => state.diplomatie?.pactes.find((p) => p.genre === genre && entre(p, a, b));

const ALLIES: ReadonlySet<GenreGarde> = new Set(["defence", "offence", "guarantee"]);
/** Deux États alliés par un même pacte ne se déclarent pas la guerre. */
export const lies = (state: WorldSimState, a: number, b: number): boolean => state.diplomatie?.pactes.some((p) => ALLIES.has(p.genre) && entre(p, a, b)) ?? false;
/** Deux États qui ont juré la paix sans s'aimer : on peut trahir sa parole, et cela se paie. */
export const paroleEntre = (state: WorldSimState, a: number, b: number): PacteSim | undefined => state.diplomatie?.pactes.find((p) => (p.genre === "truce" || p.genre === "non_aggression") && entre(p, a, b));
/** Un pacte de `e` contre `ennemi` ; `avec` : que cet autre État a signé aussi (−1 : qui que ce soit). */
export const pacteContre = (state: WorldSimState, genre: GenreGarde, e: number, avec: number, ennemi: number): PacteSim | undefined => state.diplomatie?.pactes.find((p) => p.genre === genre && p.contre === ennemi && p.membres.includes(e) && (avec < 0 || p.membres.includes(avec)));
/** L'État `e` vit sous la garantie d'un plus grand : il ne choisit plus ses pactes. */
export const protege = (state: WorldSimState, e: number): boolean => state.diplomatie?.pactes.some((p) => p.genre === "guarantee" && p.membres[0] === e) ?? false;

/** Les paires d'États (`a × S + b`) entre qui les routes restent ouvertes malgré les guerres des autres : 1 ; 2 pour un traité de commerce ou un péage commun, qui font monter le trafic. `null` : aucune. */
export function routesOuvertes(state: WorldSimState): Uint8Array | null {
  const ouvrent = state.diplomatie?.pactes.filter((p) => ROUTES_OUVERTES.has(p.genre)) ?? [];
  // §3.4 : dans une fédération, les péages sont communs.
  const federations = state.diplomatie?.corps.filter((c) => c.genre === "federation") ?? [];
  // §3.6 : une trêve des dieux épargne les marchands.
  const treves = state.diplomatie?.corps.filter((c) => c.genre === "gods_truce") ?? [];
  if (ouvrent.length + federations.length + treves.length === 0) return null;
  const S = state.states.length;
  const out = new Uint8Array(S * S);
  for (const p of ouvrent) for (const a of p.membres) for (const b of p.membres) if (a !== b) out[a * S + b] = Math.max(out[a * S + b]!, p.genre === "passage" ? 1 : 2);
  for (const c of treves) for (const a of c.membres!) for (const b of c.membres!) if (a !== b) out[a * S + b] = Math.max(out[a * S + b]!, 1);
  for (const c of federations) for (const a of c.membres!) for (const b of c.membres!) if (a !== b) out[a * S + b] = 2;
  return out;
}

/** Les États qui se partagent l'eau d'un fleuve. */
export const partagentLesEaux = (state: WorldSimState, e: number): boolean => e >= 0 && (state.diplomatie?.pactes.some((p) => p.genre === "waters" && p.membres.includes(e)) ?? false);

const ids = (state: WorldSimState, membres: readonly number[]) => membres.map((e) => state.states[e]!.id);
const idDe = (state: WorldSimState, e: number): string | null => state.states[e]?.id ?? null;
const nomDuPacte = (genre: GenreDePacte, stateIds: readonly string[], famille?: string) => `${genre}:${stateIds.join("+")}${famille ? `:${famille}` : ""}`;

/** §3.8 — signerait-on avec l'État `e` cette année ? Trente ans durant, une fois sur deux seulement avec un parjure. */
export const tientParole = (state: WorldSimState, e: number, year: number, graine: number): boolean => parjureDepuis(state, e, year) === null || tirage(graine, 9_000_000 + e, 0) >= 0.5;

/** L'événement d'une signature ; `rejoint` : qui entre dans un pacte déjà signé. Sans fait du journal qui l'explique, sa condition est dans son genre, et `because` est vide. */
export function signer(state: WorldSimState, p: Omit<PacteSim, "id" | "depuis" | "genre"> & { genre: GenreDePacte }, rejoint: number | null, year: number, because: string[], emit: Emit): string {
  const event = { kind: "pact_signed" as const, year, pact: p.genre, stateIds: ids(state, p.membres), againstId: idDe(state, p.contre), joinedId: rejoint === null ? null : idDe(state, rejoint), ...(p.convoi ? { family: p.convoi.famille, payment: p.convoi.paiement } : {}) };
  emit(event, { kind: "pacte", because });
  return eventId("pact_signed", year, nomDuPacte(p.genre, event.stateIds, p.convoi?.famille));
}

/**
 * L'État `par` sort du pacte, ou le pacte entier finit (`par` à `null`). À
 * moins de deux membres, il n'y a plus de pacte. Rend l'identifiant de
 * l'événement, que la rancune de qui a été laissé seul cite.
 */
export function rompre(state: WorldSimState, p: PacteSim, par: number | null, raison: FinDePacte, year: number, because: readonly string[], emit: Emit, lien?: string[], signature: { par?: Decideur } = {}): string {
  const pactes = state.diplomatie!.pactes;
  const avant = ids(state, p.membres);
  const sort = par === null ? null : state.states[par]!.id;
  if (par !== null) p.membres = p.membres.filter((e) => e !== par);
  // Ne pas venir, ne pas payer, attaquer malgré sa parole : tous les voisins le retiennent.
  const parjure = raison === "absent" || raison === "perjury" ? par : raison === "unpaid" ? p.membres[0]! : null;
  if (parjure !== null) state.diplomatie!.parjures = [...state.diplomatie!.parjures.filter((x) => x[0] !== parjure), [parjure, year]];
  const fini = par === null || p.membres.length < 2;
  if (fini) pactes.splice(pactes.indexOf(p), 1);
  emit({ kind: "pact_broken", year, since: p.depuis, pact: p.genre, stateIds: avant, againstId: idDe(state, p.contre), reason: raison, byStateId: sort, ended: fini, ...(p.convoi ? { family: p.convoi.famille } : {}), ...(lien ? { siteIds: lien } : {}) }, { kind: "pacte", because: [p.id, ...because], ...signature });
  return eventId("pact_broken", year, nomDuPacte(p.genre, avant, p.convoi?.famille));
}

/** Signe un pacte et le range avec les autres ; sa durée, si elle est dite, court de cette année. */
export function sceller(state: WorldSimState, n: { genre: GenreGarde; membres: number[]; contre?: number; duree?: number; because?: string[] }, year: number, emit: Emit): void {
  const pacte = { genre: n.genre, membres: n.membres, contre: n.contre ?? -1, ...(n.duree !== undefined ? { jusqua: year + n.duree } : {}) };
  const id = signer(state, pacte, null, year, n.because ?? [], emit);
  state.diplomatie!.pactes.push({ ...pacte, id, depuis: year });
}

/** Tout ce qui lie deux États vivants aujourd'hui : `[genre, membres, contre qui, depuis]` ; les convois sont à part (`present.supplies`). */
export function pactesDuPresent(state: WorldSimState): [GenreDePacte, string[], string | null, number][] {
  const vit = (e: number) => state.states[e] !== undefined && state.states[e]!.founded && state.states[e]!.mort === null;
  const out: [GenreDePacte, string[], string | null, number][] = [];
  for (const p of state.diplomatie?.pactes ?? []) {
    if (p.convoi) continue;
    const membres = p.membres.filter(vit);
    if (membres.length >= 2 && (p.contre < 0 || vit(p.contre))) out.push([p.genre, ids(state, membres), idDe(state, p.contre), p.depuis]);
  }
  const g = state.guerres;
  for (let e = 0; e < state.states.length; e++) {
    if (!vit(e)) continue;
    if (vit(g.suzerain[e]!) && !uneSeuleCouronne(state, e, g.suzerain[e]!)) out.push(["tutelage", ids(state, [e, g.suzerain[e]!]), null, g.vassalDepuis[e]!]);
    const m = state.successions?.trones[e]?.mariage;
    // Chacun des deux trônes garde le sien : on ne le dit qu'une fois, et seulement tant qu'ils se répondent.
    if (m && m.etat > e && vit(m.etat) && state.successions!.trones[m.etat]?.mariage?.etat === e) out.push(["marriage", ids(state, [e, m.etat]), null, m.annee]);
  }
  return out;
}

type Present = NonNullable<HistorySummary["present"]>;

/** §3.7 — les convois qui arrivent, et ceux qui n'arrivent plus : l'étal les lit (`economie/abondance.ts`). */
export function convoisDuPresent(state: WorldSimState, monde: Pick<MondeSim, "siteIds">): { supplies: NonNullable<Present["supplies"]>; brokenSupplies: NonNullable<Present["brokenSupplies"]> } {
  const d = state.diplomatie;
  const site = (i: number) => monde.siteIds[i]!;
  const vit = (e: number) => state.states[e]?.founded === true && state.states[e]!.mort === null;
  return {
    supplies: (d?.pactes ?? []).flatMap((p) => (p.convoi && p.membres.every(vit) ? [[p.convoi.famille, ...(ids(state, p.membres) as [string, string]), p.convoi.route.map(site), p.depuis] as NonNullable<Present["supplies"]>[number]] : [])),
    brokenSupplies: (d?.ruptures ?? []).flatMap((r) => (vit(r.acheteur) ? [[r.famille, ...(ids(state, [r.acheteur, r.vendeur]) as [string, string]), r.route.map(site), r.annee, r.raison, r.lien, r.bande] as NonNullable<Present["brokenSupplies"]>[number]] : [])),
  };
}
