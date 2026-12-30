import type { SessionEventRow } from "@/src/server/repos/sessions";

/**
 * V4-374 — Les lectures du journal (`src/server/repos/sessions.ts`) sur un tableau en mémoire, pour simuler une très
 * longue partie sans toucher la base. `lues` : combien d'événements entiers ont voyagé.
 */
export function journalSimule(journal: () => SessionEventRow[]) {
  const compte = { lues: 0 };
  const p = (e: SessionEventRow) => (e.payload as Record<string, unknown> | null) ?? {};
  const ouvre = (e: SessionEventRow) => e.actor === "player" && ["player_action", "roll"].includes(e.kind) && p(e).suite_du_tour !== true;
  const rendre = (lignes: SessionEventRow[]) => {
    compte.lues += lignes.length;
    return lignes;
  };
  return {
    compte,
    listSessionEvents: async () => rendre([...journal()]),
    listSessionEventsDepuis: async (_s: unknown, _id: string, depuis: number, b: { jusqua?: number; ecritDepuis?: string } = {}) =>
      rendre(journal().filter((e) => e.seq >= depuis && e.seq <= (b.jusqua ?? Infinity) && (b.ecritDepuis === undefined || e.created_at >= b.ecritDepuis))),
    debutDeTourJusqua: async (_s: unknown, _id: string, a: number) => journal().filter((e) => ouvre(e) && e.seq <= a).at(-1)?.seq ?? null,
    debutDesDerniersTours: async (_s: unknown, _id: string, n: number, avant: number | null = null) => journal().filter((e) => ouvre(e) && (avant === null || e.seq < avant)).at(-n)?.seq ?? null,
    listJournalDesQuetes: async (_s: unknown, _id: string, depuis = 0) =>
      journal().filter((e) => e.seq >= depuis && ["world_update", "system"].includes(e.kind) && ["quest_offer", "quest_change", "quest_negotiation", "undo_turn"].some((k) => k in p(e))),
  };
}
