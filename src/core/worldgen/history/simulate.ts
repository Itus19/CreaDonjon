import type { AbstractWorld } from "../world";
import { simulateLineages, type Lineages } from "./lineages";
import { toHistoryEvent } from "./sim/journal";
import { runSimulation } from "./sim/pas";

/**
 * Le simulateur d'histoire, couche 1 (specs/generation-du-monde.md §9,
 * ADR 0104 §7) : trois sortes d'événements, des fondations, des guerres et
 * des fins de règne, sur des siècles, au niveau des États et des villes,
 * jamais des individus.
 *
 * **Le présent est fixé.** La chronique aboutit au monde tel qu'il est :
 * chaque État existe à la fin, sa capitale est fondée avant ses autres
 * villes, les guerres imposées sont gardées telles quelles. Les guerres
 * inventées ne changent aucune frontière : les conquêtes viendront avec la
 * couche 3, qui saura les faire aboutir au présent.
 *
 * Pur et déterministe : même monde, même durée, même chronique. Depuis
 * V3.2-186 (ADR 0137), les années passent une à une dans le pas annuel
 * (`sim/pas.ts`), avec une graine par couche et par année ; cette fonction
 * applique le plafond au journal et appelle les couches 2 et 3.
 */

export type HistoryEvent =
  | { kind: "founding"; year: number; siteId: string; stateId: string | null; isStateFounding: boolean }
  | {
      kind: "war";
      year: number;
      /** `null` : toujours en cours au présent (seulement pour une guerre imposée). */
      endYear: number | null;
      attackers: string[];
      defenders: string[];
      /** Le nom imposé ; `null` pour une guerre inventée, nommée par ses camps à l'affichage. */
      name: string | null;
      imposed: boolean;
    }
  | { kind: "ruler_death"; year: number; stateId: string; rulerOrdinal: number };

export interface Chronicle {
  startYear: number;
  presentYear: number;
  events: HistoryEvent[];
  /** Événements écartés par le plafond. */
  dropped: number;
  /** V3.2-146 — couches 2 et 3 : les maisons, les souverains nommés, les usurpations et les exils. */
  lineages: Lineages;
}

export interface HistoryOptions {
  /** Durée simulée, de 10 à 2 000 ans. */
  years: number;
  /** Plafond d'événements gardés (500 par défaut) : la base est limitée (docs/QUOTAS.md). */
  maxEvents?: number;
}

const DEFAULT_MAX_EVENTS = 500;

const KIND_ORDER: Record<HistoryEvent["kind"], number> = { founding: 0, war: 1, ruler_death: 2 };

export function simulateHistory(world: AbstractWorld, options: HistoryOptions): Chronicle {
  const sim = runSimulation(world, { years: options.years });
  const presentYear = world.presentYear;

  // Le plafond (les plus importants d'abord), puis l'ordre chronologique.
  const maxEvents = options.maxEvents ?? DEFAULT_MAX_EVENTS;
  const kept = sim.journal
    .map((event, index) => ({ event, index }))
    .sort((x, y) => y.event.importance - x.event.importance || x.index - y.index)
    .slice(0, maxEvents)
    .sort((x, y) => x.event.year - y.event.year || KIND_ORDER[x.event.kind] - KIND_ORDER[y.event.kind] || x.index - y.index)
    .map((x) => toHistoryEvent(x.event));

  return {
    startYear: sim.startYear,
    presentYear,
    events: kept,
    dropped: sim.journal.length - kept.length,
    lineages: simulateLineages(world, { presentYear, events: kept }),
  };
}
