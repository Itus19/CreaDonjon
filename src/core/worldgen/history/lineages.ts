import { SeededRng } from "../../dice/rng";
import { composeFragmentName } from "../../generators/nameFragments";
import { languesDuMonde, nommer, type Langue } from "../langue";
import { deriveSeed } from "../seed";
import type { LoiDeSuccession } from "../succession";
import { stateNeighbors, type AbstractWorld } from "../world";
import type { HistoryEvent } from "./simulate";

/**
 * V3.2-146 — Les couches 2 et 3 de l'histoire du monde
 * (specs/generation-du-monde.md §9.2) : les figures et leurs maisons, puis
 * les conséquences en chaîne.
 *
 * - **Couche 2** : chaque État naît avec une maison régnante ; chaque règne
 *   de la couche 1 reçoit un souverain nommé, de la maison au pouvoir. La
 *   succession reste d'ordinaire dans la même maison.
 * - **Couche 3** : une succession peut être une usurpation (une autre maison
 *   prend le trône). Une défaite récente la rend bien plus probable (la
 *   guerre perdue coûte le trône). La maison déchue part en exil dans une
 *   ville voisine, où sa lignée vit encore au présent.
 *
 * On génère les faits, jamais leur explication (méthode de Caves of Qud) :
 * l'explication après coup viendra plus tard. Les tirages ont leur propre
 * graine : la couche 1 ne change pas d'un octet.
 *
 * Module PUR et déterministe : même monde, même chronique, mêmes lignées.
 */

export interface House {
  /** Identifiant stable, en minuscules : `orsel`. */
  id: string;
  /** Le nom à afficher : « Orsel ». */
  name: string;
  /** L'État où la maison est née. */
  stateId: string;
  foundedYear: number;
}

export interface Ruler {
  name: string;
  houseId: string;
  stateId: string;
  /** Le numéro du règne, comme celui de la fin de règne de la couche 1. */
  ordinal: number;
  startYear: number;
  /** `null` : règne toujours au présent. */
  endYear: number | null;
}

export type LineageEvent =
  | {
      kind: "usurpation";
      year: number;
      stateId: string;
      usurperHouseId: string;
      deposedHouseId: string;
      /** La guerre perdue juste avant, si c'est elle qui a coûté le trône (couche 3). */
      afterWarYear: number | null;
    }
  /** V4-44 — une autre maison monte sur le trône selon la loi, sans le prendre : elle est élue, ou désignée. */
  | { kind: "accession"; year: number; stateId: string; houseId: string; fromHouseId: string; law: LoiDeSuccession }
  | { kind: "exile"; year: number; houseId: string; fromStateId: string; siteId: string };

export interface Lineages {
  houses: House[];
  rulers: Ruler[];
  events: LineageEvent[];
}

/** Une succession sur tant tourne à l'usurpation, en temps ordinaire. */
const USURPATION_ODDS = 7;
/** Après une défaite, une sur tant. */
const USURPATION_ODDS_AFTER_DEFEAT = 2;
/** V4-44 : après une crise de succession, une sur tant. */
const USURPATION_ODDS_AFTER_CRISIS = 3;
/** V4-44 : la chance qu'une élection, ou une désignation, porte une autre maison ; elle revient une fois sur deux à une maison qui a déjà régné. */
export const AUTRE_MAISON: Partial<Record<LoiDeSuccession, number>> = { election: 0.5, designation: 0.2 };

/** Ce que la simulation dit de chaque trône : sa loi à chaque époque, et l'année de ses crises. */
export interface TronesDeLHistoire {
  loi(stateId: string, year: number): LoiDeSuccession;
  crise(stateId: string, year: number): boolean;
}

/** Une défaite compte pour la succession qui la suit de près. */
const DEFEAT_WINDOW = 3;

const GIVEN_START = ["Al", "Ber", "Cor", "Dar", "El", "Fal", "Gar", "Hal", "Is", "Jor", "Kel", "Lor", "Mar", "Nor", "Or", "Per", "Ros", "Sel", "Tor", "Ul", "Val", "Wen", "Yr", "Zan"];
const GIVEN_MID = ["a", "e", "i", "o", "an", "el", "is"];
const GIVEN_END = ["dric", "wen", "mund", "ric", "ane", "ys", "orn", "ith", "ald", "eth", "ance", "ion", "ra", "ine", "ard", "o"];
const HOUSE_START = ["Ors", "Var", "Bel", "Cal", "Dren", "Esc", "Fen", "Gal", "Hav", "Ir", "Lys", "Mor", "Nev", "Os", "Pell", "Quen", "Rav", "Sol", "Tar", "Vel"];
const HOUSE_END = ["el", "n", "ec", "ard", "mont", "ier", "ane", "ot", "in", "as", "eux", "ac"];

const pick = <T>(rng: SeededRng, items: readonly T[]): T => items[rng.nextInt(items.length)]!;

/** Un prénom de souverain, dans la langue de son peuple (V4-37) quand on la connaît ; exporté pour les règnes d'après le présent (`apres.ts`, V3.2-158). */
export function givenName(rng: SeededRng, langue?: Langue | null): string {
  if (langue) return nommer(langue, "people", rng);
  return composeFragmentName(pick(rng, GIVEN_START), rng.nextInt(4) === 0 ? pick(rng, GIVEN_MID) : null, pick(rng, GIVEN_END));
}

/** Un nom de maison ; mêmes tirages que la naissance d'une maison, exporté pour `apres.ts` (V3.2-158). */
export function houseName(rng: SeededRng, langue?: Langue | null): string {
  if (langue) return nommer(langue, "houses", rng);
  return composeFragmentName(pick(rng, HOUSE_START), null, pick(rng, HOUSE_END));
}

/** L'identifiant d'une maison d'après son nom : « Orsel » donne `orsel`. */
export function houseIdOf(name: string): string {
  return name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-");
}

/** V3.2-191 — les vaincus d'une paix, tels que la simulation les a joués (personne après une paix blanche). */
export function warLosers(peace: Extract<HistoryEvent, { kind: "war_end" }>): string[] {
  return peace.winner === "attackers" ? peace.defenders : peace.winner === "defenders" ? peace.attackers : [];
}

export function simulateLineages(world: AbstractWorld, chronicle: { presentYear: number; events: readonly HistoryEvent[] }, langues: ReadonlyMap<string, Langue> = languesDuMonde(world), finsDeRegne: ReadonlyMap<string, readonly number[]> = new Map(), trones?: TronesDeLHistoire, naissances?: ReadonlyMap<string, number>): Lineages {
  const rng = new SeededRng(deriveSeed(world.seed, "history", 2));
  const houses: House[] = [];
  const rulers: Ruler[] = [];
  const events: LineageEvent[] = [];
  const takenNames = new Set<string>();
  const neighbors = stateNeighbors(world);

  const langueDe = new Map(world.states.map((s) => [s.id, s.cultureId === null ? undefined : langues.get(s.cultureId)]));
  const newHouse = (stateId: string, year: number): House => {
    let name = houseName(rng, langueDe.get(stateId));
    for (let n = 2; takenNames.has(name.toLowerCase()); n++) name = `${name.replace(/ \d+$/, "")} ${n}`;
    takenNames.add(name.toLowerCase());
    const house = { id: houseIdOf(name), name, stateId, foundedYear: year };
    houses.push(house);
    return house;
  };

  // La ville d'exil : la capitale d'un État voisin, sinon une autre ville de l'État, sinon nulle part.
  const exileSite = (stateId: string): string | null => {
    const capital = world.states.find((s) => s.id === stateId)?.capitalSiteId;
    const abroad = [...(neighbors.get(stateId) ?? [])].sort().map((n) => world.states.find((s) => s.id === n)?.capitalSiteId).filter((id): id is string => !!id);
    if (abroad.length > 0) return pick(rng, abroad);
    const home = world.sites.filter((s) => s.stateId === stateId && s.id !== capital).map((s) => s.id).sort();
    return home.length > 0 ? pick(rng, home) : null;
  };

  const foundings = new Map(chronicle.events.flatMap((e) => (e.kind === "founding" && e.isStateFounding && e.stateId ? [[e.stateId, e.year] as const] : [])));
  const paix = chronicle.events.filter((e): e is Extract<HistoryEvent, { kind: "war_end" }> => e.kind === "war_end");

  for (const state of [...world.states].sort((a, b) => a.id.localeCompare(b.id))) {
    const founded = foundings.get(state.id);
    if (founded === undefined) continue;
    // Un royaume né en cours de route : sa première maison commence avec lui, pas avec la ville.
    const debut = Math.max(founded, naissances?.get(state.id) ?? founded);
    const deaths = chronicle.events
      .filter((e): e is Extract<HistoryEvent, { kind: "ruler_death" }> => e.kind === "ruler_death" && e.stateId === state.id)
      .sort((a, b) => a.rulerOrdinal - b.rulerOrdinal);
    let house = newHouse(state.id, debut);
    let start = debut;
    // Un règne par fin de règne gardée, puis celui qui dure au présent.
    const reigns = [...deaths.map((d) => ({ ordinal: d.rulerOrdinal, end: d.year as number | null })), { ordinal: (deaths.at(-1)?.rulerOrdinal ?? 0) + 1, end: null }];
    for (const [i, reign] of reigns.entries()) {
      // V4-41 : le tamis n'a pas gardé toutes les fins de règne. Ce règne-ci commence à la dernière qui a eu lieu avant sa fin :
      // personne ne règne plus longtemps qu'il ne vit.
      for (const fin of finsDeRegne.get(state.id) ?? []) if (fin > start && (reign.end === null || fin < reign.end)) start = fin;
      if (i > 0) {
        const defeat = paix
          .filter((w) => w.year <= start && w.year >= start - DEFEAT_WINDOW && warLosers(w).includes(state.id))
          .sort((a, b) => b.year - a.year)[0];
        const loi = trones?.loi(state.id, start) ?? "primogeniture";
        const chances = defeat ? USURPATION_ODDS_AFTER_DEFEAT : trones?.crise(state.id, start) ? USURPATION_ODDS_AFTER_CRISIS : USURPATION_ODDS;
        if (rng.nextInt(chances) === 0) {
          const deposed = house;
          house = newHouse(state.id, start);
          events.push({ kind: "usurpation", year: start, stateId: state.id, usurperHouseId: house.id, deposedHouseId: deposed.id, afterWarYear: defeat?.year ?? null });
          const site = exileSite(state.id);
          if (site) events.push({ kind: "exile", year: start, houseId: deposed.id, fromStateId: state.id, siteId: site });
        } else if (rng.nextInt(1_000) < 1_000 * (AUTRE_MAISON[loi] ?? 0)) {
          const avant = house;
          const connues = houses.filter((h) => h.stateId === state.id && h.id !== avant.id);
          house = connues.length > 0 && rng.nextInt(2) === 0 ? pick(rng, connues) : newHouse(state.id, start);
          events.push({ kind: "accession", year: start, stateId: state.id, houseId: house.id, fromHouseId: avant.id, law: loi });
        }
      }
      rulers.push({ name: `${givenName(rng, langueDe.get(state.id))} ${house.name}`, houseId: house.id, stateId: state.id, ordinal: reign.ordinal, startYear: start, endYear: reign.end });
      if (reign.end !== null) start = reign.end;
    }
  }

  events.sort((a, b) => a.year - b.year || (a.kind === b.kind ? 0 : a.kind === "usurpation" ? -1 : 1));
  return { houses, rulers, events };
}

/** La maison qui règne sur cet État au présent. */
export function rulingHouse(lineages: Lineages, stateId: string): string | null {
  return lineages.rulers.find((r) => r.stateId === stateId && r.endYear === null)?.houseId ?? null;
}
