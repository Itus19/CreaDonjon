import type { RoutesSim, WorldSimState } from "./etat";
import type { Cause } from "./journal";
import type { MondeSim } from "./monde";
import type { HistoryEvent } from "../simulate";

/**
 * V5-18 (specs/histoire-du-monde.md §35.7) — ce qu'est un chemin, et ce qu'il
 * relie : l'écriture d'un changement, le chemin des colons, et le compte des
 * morceaux du réseau. Les règles de l'année sont dans `routes.ts`.
 */

export const EFFACE = 0;
export const SENTIER = 1;
export const ROUTE = 2;

export type Emit = (event: HistoryEvent, cause?: Cause) => void;

/** V5-18 (§35.7) — les colons de `mere` viennent de fonder `i` : leurs pas tracent un sentier, depuis leur ville ou la dernière qu'ils ont traversée. */
export function cheminDesColons(state: WorldSimState, year: number, monde: MondeSim, i: number, mere: number, fondation: string, emit: Emit): void {
  if (!monde.routesLibres || state.routes === undefined || mere < 0) return;
  let pris = -1;
  let cout = Infinity;
  monde.voisins[i].forEach((j, v) => {
    const l = monde.duDemi[monde.debutLiens[i] + v];
    const c = j === mere ? -1 : monde.voisinsEffort[i][v];
    if (l >= 0 && state.sites[j].founded && c < cout) [pris, cout] = [l, c];
  });
  if (pris >= 0 && state.routes.genre[pris] === EFFACE) changer(state, year, monde, pris, SENTIER, { kind: "fondation", because: [fondation] }, emit);
}

/** Les villes que les chemins tracés relient : deux villes de même tête sont du même morceau. */
export function reseau(monde: Pick<MondeSim, "siteIds" | "liens">, genre: readonly number[]): { tete: (i: number) => number; unir: (a: number, b: number) => void } {
  const chef = Int32Array.from(monde.siteIds, (_, i) => i);
  const tete = (i: number): number => {
    while (chef[i] !== i) i = chef[i] = chef[chef[i]];
    return i;
  };
  const unir = (a: number, b: number) => void (chef[tete(a)] = tete(b));
  for (let l = 0; l < genre.length; l++) if (genre[l] !== EFFACE) unir(monde.liens.a[l], monde.liens.b[l]);
  return { tete, unir };
}

/** Ce qu'on a déjà compté du réseau, oublié dès qu'un chemin change : les morceaux reliés, et les liens dont on sait si l'on peut s'en passer. */
const comptes = new WeakMap<RoutesSim, { relies?: ReturnType<typeof reseau>; seRejoignent: Map<number, boolean> }>();
export function compte(r: RoutesSim) {
  let c = comptes.get(r);
  if (!c) comptes.set(r, (c = { seRejoignent: new Map() }));
  return c;
}
/** Un chemin de plus relie ses deux bouts ; un de moins ne sépare que si l'on ne pouvait s'en passer. Entre le sentier et la route, rien ne change. */
function recompter(r: RoutesSim, monde: MondeSim, l: number, vers: number): void {
  const c = comptes.get(r);
  if (!c || (vers !== EFFACE && r.genre[l] !== EFFACE)) return;
  if (vers !== EFFACE) {
    const [a, b] = [monde.liens.a[l], monde.liens.b[l]];
    const raccourci = c.relies === undefined || c.relies.tete(a) === c.relies.tete(b);
    c.relies?.unir(a, b);
    // Un raccourci fait une boucle : des chemins dont on ne pouvait se passer le peuvent peut-être.
    if (raccourci) for (const [k, oui] of c.seRejoignent) if (!oui) c.seRejoignent.delete(k);
    return;
  }
  if (!c.seRejoignent.get(l)) c.relies = undefined;
  c.seRejoignent.clear();
}
/** Sans ce chemin, un autre mène-t-il d'un bout à l'autre ? */
export function seRejoignentSans(monde: MondeSim, r: RoutesSim, l: number): boolean {
  const { seRejoignent } = compte(r);
  let oui = seRejoignent.get(l);
  if (oui === undefined) {
    const { tete } = reseau(monde, r.genre.map((g, k) => (k === l ? EFFACE : g)));
    seRejoignent.set(l, (oui = tete(monde.liens.a[l]) === tete(monde.liens.b[l])));
  }
  return oui;
}

/** Un chemin change de genre, et le journal l'écrit avec sa cause. */
export function changer(state: WorldSimState, year: number, monde: MondeSim, l: number, vers: 0 | 1 | 2, cause: Cause, emit: Emit): void {
  const r = state.routes;
  if (r === undefined) return;
  recompter(r, monde, l, vers);
  const gagne = vers > r.genre[l];
  r.genre[l] = vers;
  r.depuis[l] = year;
  const { a, b } = monde.liens;
  const siteIds: [string, string] = [monde.siteIds[a[l]], monde.siteIds[b[l]]];
  const maitres = [state.politique.maitre[a[l]], state.politique.maitre[b[l]]].filter((e) => e >= 0);
  const stateIds = [...new Set(maitres.map((e) => state.states[e].id))];
  if (gagne) emit({ kind: "road_built", year, siteIds, stateIds, to: vers === ROUTE ? "road" : "trail" }, cause);
  else emit({ kind: "road_lost", year, siteIds, stateIds, to: vers === SENTIER ? "trail" : "erased" }, cause);
}
