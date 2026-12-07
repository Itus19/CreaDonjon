import type { HistoryEvent } from "../simulate";

/**
 * V3.2-186 — Le journal de la simulation : chaque événement daté, avec son
 * importance (ce qui résiste au plafond, puis au tamis de V3.2-193) et, quand
 * le moteur la connaît, sa cause structurée. La cause est un fait, jamais une
 * phrase : l'explication rédigée viendra après coup (spec §3, principe 2).
 */
export type Cause =
  | { kind: "voisinage" }
  /**
   * V3.2-187 (spec §12.5) — ce qui a affamé une région : le terme de perte le
   * plus lourd (`part` : sa part de la perte, 0 à 1) et les événements dont la
   * famine découle (`because`, leurs identifiants `eventId`).
   */
  | { kind: "secheresse" | "eruption" | "froid" | "pluies" | "sauterelles"; part: number; because: string[] }
  /** V3.2-188 — une crue (la pluie de l'année), un incendie (la sécheresse en cours), une épidémie (ce qui pesait à sa naissance). */
  | { kind: "pluie" | "densite" | "famine" | "guerre"; because: string[] }
  /** V3.2-189 — une fondation : la pression d'une ville mère, ou la date limite du plan ; `because` : la fondation de la ville mère. */
  | { kind: "pression" | "limite" | "depart"; because: string[] }
  /** V3.2-190 — un âge d'or (la paix, le commerce) ou une crise (la guerre, la famine, le commerce perdu). */
  | { kind: "paix" | "commerce"; because: string[] }
  /** V3.2-191 — une guerre déclarée : le facteur le plus lourd ; pour une rancune, les paix qui l'ont fait naître. */
  | { kind: "rapport_de_force" | "rancune" | "disette" | "hostilite" | "expansion"; because: string[] }
  /** V3.2-192 — un fait du règlement final ; `because` : la rancune ou la guerre qui le rend plausible. */
  | { kind: "reglement"; because: string[] };

/**
 * V3.2-187 (spec §12.5) — l'identifiant stable d'un événement,
 * `genre:année:sujet`. Même monde, même graine : mêmes identifiants. La frise
 * le reprend (`history:` devant).
 */
export function eventId(kind: HistoryEvent["kind"], year: number, subject: string): string {
  return `${kind}:${year}:${subject}`;
}

/** L'identifiant d'un événement du journal. */
export function idOf(event: HistoryEvent): string {
  switch (event.kind) {
    case "founding":
    case "refounding":
    case "ruin":
      return eventId(event.kind, event.year, event.siteId);
    case "exodus":
      return eventId(event.kind, event.year, `${event.regionId}:${event.reason}`);
    case "war":
    case "war_end":
      return eventId(event.kind, event.year, [...event.attackers, ...event.defenders].join("+"));
    case "town_taken":
    case "rallying":
    case "independence":
      return eventId(event.kind, event.year, event.siteId);
    case "treaty":
    case "uprising":
      return eventId(event.kind, event.year, `${event.fromStateId}>${event.toStateId}:${event.siteIds[0] ?? ""}`);
    case "capital_moved":
    case "state_fall":
      return eventId(event.kind, event.year, event.stateId);
    case "ruler_death":
      return eventId(event.kind, event.year, `${event.stateId}:${event.rulerOrdinal}`);
    case "eruption":
      return eventId(event.kind, event.year, event.volcanoId);
    case "drought":
    case "famine":
    case "flood":
    case "earthquake":
    case "locusts":
    case "storm":
      return eventId(event.kind, event.year, event.regionId);
    case "fire":
      return eventId(event.kind, event.year, event.siteId);
    case "epidemic":
      return eventId(event.kind, event.year, event.originSiteId);
    case "economic_era":
    case "state_birth":
      return eventId(event.kind, event.year, event.stateId);
    case "climate_era":
      return eventId(event.kind, event.year, event.tone);
  }
}

/**
 * V3.2-187 (spec §12.10) — la famille d'un événement, pour le partage du
 * plafond en attendant le tamis de V3.2-193.
 */
export type Famille = "climat" | "catastrophes" | "population" | "economie" | "politique" | "fondations" | "regnes";

export function familleOf(event: HistoryEvent): Famille {
  switch (event.kind) {
    case "climate_era":
    case "drought":
    case "famine":
      return "climat";
    case "eruption":
    case "flood":
    case "earthquake":
    case "locusts":
    case "storm":
    case "fire":
    case "epidemic":
      return "catastrophes";
    case "war":
      return "politique";
    case "economic_era":
      return "economie";
    case "state_birth":
    case "war_end":
    case "town_taken":
    case "capital_moved":
    case "state_fall":
    case "treaty":
    case "rallying":
    case "independence":
    case "uprising":
      return "politique";
    case "founding":
    case "refounding":
      return "fondations";
    case "ruin":
    case "exodus":
      return "population";
    case "ruler_death":
      return "regnes";
  }
}

/**
 * V3.2-187 (spec §12.10) — le plafond provisoire : chaque famille a droit à
 * une part égale, remplie par importance ; les places qu'une famille laisse
 * vont aux autres. Rend les indices gardés dans le journal, dans l'ordre du
 * journal. V3.2-193 remplacera cette règle par la couverture par siècle.
 */
export function plafonnerParFamille(journal: readonly SimEvent[], max: number): number[] {
  const familles = new Map<Famille, number[]>();
  const parImportance = (a: number, b: number) => journal[b].importance - journal[a].importance || a - b;
  // Les faits que le présent impose (fondations d'États, guerres de la carte) passent avant tout partage.
  const imposes = journal.flatMap((e, index) => (e.importance >= IMPORTANCE_IMPOSEE ? [index] : [])).sort(parImportance).slice(0, Math.max(0, max));
  const dejaPris = new Set(imposes);
  journal.forEach((event, index) => {
    if (dejaPris.has(index)) return;
    const f = familleOf(event);
    const list = familles.get(f);
    if (list) list.push(index);
    else familles.set(f, [index]);
  });
  // Les familles les moins fournies d'abord : ce qu'elles laissent revient aux suivantes.
  const ordre = [...familles.values()].map((l) => l.sort(parImportance)).sort((a, b) => a.length - b.length);
  const gardes: number[] = [...imposes];
  const restes: number[] = [];
  let places = Math.max(0, max) - imposes.length;
  ordre.forEach((list, k) => {
    const part = Math.floor(places / (ordre.length - k));
    const prises = Math.min(list.length, part);
    gardes.push(...list.slice(0, prises));
    restes.push(...list.slice(prises));
    places -= prises;
  });
  // L'arrondi laisse quelques places : elles vont aux plus importants qui restent.
  gardes.push(...restes.sort(parImportance).slice(0, places));
  return gardes.sort((a, b) => a - b);
}

export type SimEvent = HistoryEvent & { importance: number; cause?: Cause };

/** L'importance des faits que le présent impose : la fondation d'un État, une guerre de la carte. */
const IMPORTANCE_IMPOSEE = 10;

/** Plus un événement compte pour la toile de fond, plus il est important. */
export function importanceOf(event: HistoryEvent): number {
  switch (event.kind) {
    case "founding":
      return event.isStateFounding ? IMPORTANCE_IMPOSEE : 3;
    case "war":
      return event.imposed ? IMPORTANCE_IMPOSEE : 5 + Math.min(3, ((event.endYear ?? event.year) - event.year) / 2);
    case "ruler_death":
      return 1;
    case "refounding":
      return 3;
    case "ruin":
      return 4 + (event.foundedYear !== null && event.year - event.foundedYear > 200 ? 1 : 0);
    case "exodus":
      return 2 + Math.min(3, event.people / 5_000);
    case "climate_era":
      return 7;
    case "economic_era":
      return 4 + Math.min(3, ((event.endYear ?? event.year) - event.year) / 15);
    case "state_birth":
      return 8;
    case "war_end":
      return 4 + (event.winner === null ? 0 : 1) + Math.min(2, event.siteIds.length / 2) + (event.vassal ? 1 : 0);
    case "town_taken":
      return 4;
    case "capital_moved":
      return 6;
    case "state_fall":
      return 9;
    case "treaty":
    case "uprising":
      return 4 + Math.min(2, event.siteIds.length / 2);
    case "rallying":
    case "independence":
      return 3;
    case "eruption":
      return 6;
    case "drought":
      return 2 + Math.min(3, ((event.endYear ?? event.year) - event.year) / 2);
    case "epidemic":
      return 4 + Math.min(4, event.siteCount / 10);
    case "earthquake":
    case "flood":
    case "storm":
      return 1 + Math.min(3, 30 * event.deathShare) + Math.min(1, event.siteIds.length / 5);
    case "locusts":
      return 1.5 + Math.min(1.5, event.siteIds.length / 5);
    case "fire":
      return 1 + 3 * event.wealthLoss;
    case "famine":
      // Au plus 8 : une famine ne passe jamais pour un fait imposé.
      return 2 + 3 * event.severity + Math.min(1.5, event.siteIds.length / 5) + Math.min(1.5, ((event.endYear ?? event.year) - event.year) / 2);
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
