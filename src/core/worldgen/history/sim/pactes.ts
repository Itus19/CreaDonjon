import type { FinDePacte, GenreDePacte } from "../../pactes";
import type { HistoryEvent } from "../simulate";
import type { WorldSimState } from "./etat";
import { eventId, type Cause } from "./journal";

/**
 * V4-279 (`specs/societes.md` §3.2) — les pactes vivants, gardés dans l'état,
 * et ce que les autres couches y lisent. Leur naissance et leur fin ordinaire
 * sont dans `diplomatie.ts` ; les guerres y lisent qui défend qui, et disent
 * qui n'est pas venu.
 */

type Emit = (event: HistoryEvent, cause?: Cause) => void;

export interface PacteSim {
  /** L'événement de sa signature : la cause de tout ce qui en découle. */
  id: string;
  genre: Extract<GenreDePacte, "defence">;
  /** Les États, par indice ; qui a signé d'abord, puis qui s'est joint. */
  membres: number[];
  contre: number;
  depuis: number;
}

export interface DiplomatieSim {
  pactes: PacteSim[];
}

export const diplomatieInitiale = (): DiplomatieSim => ({ pactes: [] });

/** Le pacte de défense de l'État `e` ; un seul à la fois. */
export const defenseDe = (state: WorldSimState, e: number): PacteSim | undefined => state.diplomatie?.pactes.find((p) => p.membres.includes(e));

/** Deux États tenus par un même pacte ne se déclarent pas la guerre. */
export const lies = (state: WorldSimState, a: number, b: number): boolean => state.diplomatie?.pactes.some((p) => p.membres.includes(a) && p.membres.includes(b)) ?? false;

const ids = (state: WorldSimState, membres: readonly number[]) => membres.map((e) => state.states[e]!.id);

/** L'événement d'une signature ; `rejoint` : qui entre dans un pacte déjà signé. */
export function signer(state: WorldSimState, p: Omit<PacteSim, "id" | "depuis">, rejoint: number | null, year: number, cause: Cause | undefined, emit: Emit): string {
  const event = { kind: "pact_signed" as const, year, pact: p.genre, stateIds: ids(state, p.membres), againstId: state.states[p.contre]!.id, joinedId: rejoint === null ? null : state.states[rejoint]!.id };
  emit(event, cause);
  return eventId("pact_signed", year, `${p.genre}:${event.stateIds.join("+")}`);
}

/**
 * L'État `par` sort du pacte, ou le pacte entier finit (`par` à `null`). À
 * moins de deux membres, il n'y a plus de pacte. Rend l'identifiant de
 * l'événement, que la rancune de qui a été laissé seul cite.
 */
export function rompre(state: WorldSimState, p: PacteSim, par: number | null, raison: FinDePacte, year: number, because: readonly string[], emit: Emit): string {
  const pactes = state.diplomatie!.pactes;
  const avant = ids(state, p.membres);
  const sort = par === null ? null : state.states[par]!.id;
  if (par !== null) p.membres = p.membres.filter((e) => e !== par);
  const fini = par === null || p.membres.length < 2;
  if (fini) pactes.splice(pactes.indexOf(p), 1);
  emit({ kind: "pact_broken", year, since: p.depuis, pact: p.genre, stateIds: avant, againstId: state.states[p.contre]!.id, reason: raison, byStateId: sort, ended: fini }, { kind: "pacte", because: [p.id, ...because] });
  return eventId("pact_broken", year, `${p.genre}:${avant.join("+")}`);
}

/** Tout ce qui lie deux États vivants aujourd'hui : `[genre, membres, contre qui, depuis]`. */
export function pactesDuPresent(state: WorldSimState): [GenreDePacte, string[], string | null, number][] {
  const vit = (e: number) => state.states[e] !== undefined && state.states[e]!.founded && state.states[e]!.mort === null;
  const out: [GenreDePacte, string[], string | null, number][] = [];
  for (const p of state.diplomatie?.pactes ?? []) {
    const membres = p.membres.filter(vit);
    if (membres.length >= 2 && vit(p.contre)) out.push([p.genre, ids(state, membres), state.states[p.contre]!.id, p.depuis]);
  }
  const g = state.guerres;
  for (let e = 0; e < state.states.length; e++) {
    if (!vit(e)) continue;
    if (vit(g.suzerain[e]!)) out.push(["tutelage", ids(state, [e, g.suzerain[e]!]), null, g.vassalDepuis[e]!]);
    const m = state.successions?.trones[e]?.mariage;
    // Chacun des deux trônes garde le sien : on ne le dit qu'une fois, et seulement tant qu'ils se répondent.
    if (m && m.etat > e && vit(m.etat) && state.successions!.trones[m.etat]?.mariage?.etat === e) out.push(["marriage", ids(state, [e, m.etat]), null, m.annee]);
  }
  return out;
}
