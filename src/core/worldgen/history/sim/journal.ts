import type { HistoryEvent } from "../simulate";

/**
 * V3.2-186 — Le journal de la simulation : chaque événement daté, avec son
 * importance (ce qui résiste au plafond, puis au tamis de V3.2-193) et, quand
 * le moteur la connaît, sa cause structurée. La cause est un fait, jamais une
 * phrase : l'explication rédigée viendra après coup (spec §3, principe 2).
 */
export type Cause = { kind: "voisinage" };

export type SimEvent = HistoryEvent & { importance: number; cause?: Cause };

/** Plus un événement compte pour la toile de fond, plus il est important. */
export function importanceOf(event: HistoryEvent): number {
  switch (event.kind) {
    case "founding":
      return event.isStateFounding ? 10 : 3;
    case "war":
      return event.imposed ? 10 : 5 + Math.min(3, ((event.endYear ?? event.year) - event.year) / 2);
    case "ruler_death":
      return 1;
    case "cold_era":
      return 7;
    case "eruption":
      return 6;
    case "drought":
      return 2 + Math.min(3, (event.endYear - event.year) / 2);
    case "famine":
      return 2 + 4 * event.severity + Math.min(2, event.siteIds.length / 5);
  }
}

/** L'événement tel que la chronique le rend : sans importance ni cause. */
export function toHistoryEvent(event: SimEvent): HistoryEvent {
  const copy: Partial<SimEvent> = { ...event };
  delete copy.importance;
  delete copy.cause;
  return copy as HistoryEvent;
}

export interface CenturySummary {
  /** Première année du siècle simulé (le premier commence à l'année de départ). */
  from: number;
  /** Dernière année, incluse. */
  to: number;
  total: number;
  byKind: Partial<Record<SimEvent["kind"], number>>;
}

/** Le journal siècle par siècle, pour l'aperçu (`npm run apercu:histoire`). Chaque siècle a sa ligne, même vide. */
export function summarizeByCentury(journal: readonly SimEvent[], startYear: number, presentYear: number): CenturySummary[] {
  const out: CenturySummary[] = [];
  for (let from = startYear; from < presentYear; from += 100) {
    out.push({ from, to: Math.min(from + 99, presentYear), total: 0, byKind: {} });
  }
  for (const event of journal) {
    const row = out[Math.min(out.length - 1, Math.max(0, Math.floor((event.year - startYear) / 100)))];
    if (!row) continue;
    row.total += 1;
    row.byKind[event.kind] = (row.byKind[event.kind] ?? 0) + 1;
  }
  return out;
}
