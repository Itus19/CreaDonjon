import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SessionEventRow } from "@/src/server/repos/sessions";
import { lastUndoableTurn } from "@/src/core/rules/turnUndo";
import { recollerFil } from "@/lib/solo/recollerFil";

/** V4-374 — Une partie de 2 500 événements : le fil s'ouvre sur sa fin, remonte page par page, et le dernier tour s'annule. La base est simulée. */
let journal: SessionEventRow[] = [];
const simule = await vi.hoisted(async () => (await import("@/src/server/testUtils/journalSimule")).journalSimule);
const base = simule(() => journal);

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/sessions", () => ({
  listSessionEvents: (...a: Parameters<typeof base.listSessionEvents>) => base.listSessionEvents(...a),
  listSessionEventsDepuis: (...a: Parameters<typeof base.listSessionEventsDepuis>) => base.listSessionEventsDepuis(...a),
  debutDeTourJusqua: (...a: Parameters<typeof base.debutDeTourJusqua>) => base.debutDeTourJusqua(...a),
  debutDesDerniersTours: (...a: Parameters<typeof base.debutDesDerniersTours>) => base.debutDesDerniersTours(...a),
  listJournalDesQuetes: (...a: Parameters<typeof base.listJournalDesQuetes>) => base.listJournalDesQuetes(...a),
}));

const { TOURS_DU_FIL, buildFilApres, buildFilAvant, buildFilForSession, buildFilOuverture } = await import("./turnFil");
const { finDuJournal, versJournal } = await import("./finDuJournal");
const db = {} as SupabaseClient<Database>;
const lecture = { maintenant: { day: 60, hour: 8, minute: 0 }, replier: true, notesDeCombat: false };

const heure = (tour: number) => ({ day: 1 + Math.floor(tour / 10), hour: 8 + (tour % 10), minute: 0 });
const ajouter = (kind: string, actor: string, payload: Record<string, unknown>) => {
  const seq = journal.length + 1;
  journal.push({ id: `e${seq}`, session_id: "s", seq, kind, actor, actor_user_id: null, payload: payload as SessionEventRow["payload"], created_at: new Date(Date.UTC(2026, 11, 1) + seq * 1000).toISOString() });
  return `e${seq}`;
};
/** Un tour : le geste, ce qu'il change, une note du monde, le récit, et parfois un geste de plus dans le même tour de combat. */
const jouer = (tour: number) => {
  const geste = ajouter("player_action", "player", { intent: { text: `geste ${tour}` }, undo_before: { entity_id: "pj", scene: { time: heure(tour), locationId: "l" } } });
  ajouter("rule_application", "system", { changes_text: [`changement ${tour}`] });
  if (tour % 7 === 0) ajouter("roll", "player", { suite_du_tour: true });
  ajouter("world_update", "system", { note: `monde ${tour}` });
  ajouter("narration", "ai", { text: `récit ${tour}`, from_event: geste });
};

beforeEach(() => {
  journal = [];
  for (let tour = 0; journal.length < 2500; tour++) jouer(tour);
  base.compte.lues = 0;
});

describe("une partie de 2 500 événements", () => {
  it("s'ouvre sur ses derniers tours", async () => {
    const { items, depuis } = await buildFilOuverture(db, "s", lecture);
    expect(items.at(-1)?.seq).toBe(journal.length);
    expect(items.filter((i) => i.kind === "player_action")).toHaveLength(TOURS_DU_FIL);
    expect(items[0]).toMatchObject({ kind: "player_action", seq: depuis });
    expect(base.compte.lues).toBeLessThan(200);
  });

  it("remonte page par page jusqu'au début, et rend exactement le fil entier", async () => {
    const entier = await buildFilForSession(db, "s", lecture.maintenant);
    let { items, depuis } = await buildFilOuverture(db, "s", lecture);
    while (depuis > 0) {
      const page = await buildFilAvant(db, "s", depuis, lecture);
      items = [...page.items, ...items];
      depuis = page.depuis;
    }
    expect(items).toEqual(entier);
  });

  it("une page ancienne sait ce que la suite a défait, et ce qu'elle a répondu", async () => {
    const { depuis } = await buildFilOuverture(db, "s", lecture);
    const ancien = journal.findLast((e) => e.seq < depuis && e.kind === "world_update")!;
    ancien.payload = { quest_offer: { block_id: "q", entity_id: "f", title: "Le registre", objectives: [] } };
    const defait = journal.findLast((e) => e.seq < ancien.seq && e.kind === "narration")!;
    ajouter("world_update", "player", { quest_change: { block_id: "q", decision: "accepted" } });
    ajouter("system", "player", { undo_turn: { event_ids: [defait.id] } });
    const { items } = await buildFilAvant(db, "s", depuis, lecture);
    expect(items.find((i) => i.kind === "quest_offer")).toMatchObject({ etat: "acceptee" });
    expect(items.map((i) => i.id)).not.toContain(defait.id);
    expect(items.every((i) => i.seq < depuis)).toBe(true);
  });

  it("relire tout ce qu'on montre après une annulation part du même début", async () => {
    const { depuis } = await buildFilOuverture(db, "s", lecture);
    ajouter("system", "player", { undo_turn: { event_ids: lastUndoableTurn(journal.map(versJournal))!.eventIds } });
    const relu = await buildFilOuverture(db, "s", { ...lecture, depuis });
    expect(relu.depuis).toBe(depuis);
    expect(relu.items.filter((i) => i.kind === "player_action")).toHaveLength(TOURS_DU_FIL - 1);
  });

  it("un geste qui continue un tour de combat ne coupe pas ce tour : sa ligne reste entière", async () => {
    let connus = (await buildFilOuverture(db, "s", lecture)).items;
    ajouter("player_action", "player", { intent: { text: "frapper" } });
    ajouter("rule_application", "system", { changes_text: ["touché"] });
    ajouter("roll", "player", { suite_du_tour: true });
    ajouter("rule_application", "system", { changes_text: ["dégâts"] });
    const { items, depuis } = await buildFilApres(db, "s", journal.length - 1, lecture.maintenant);
    connus = recollerFil(connus, items, depuis, true);
    expect(connus.at(-1)).toMatchObject({ kind: "turn_summary", changes: ["touché", "dégâts"], last: true });
  });
});

describe("finDuJournal", () => {
  const dernier = (j: Parameters<typeof lastUndoableTurn>[0]) => lastUndoableTurn(j) !== null;

  it("trouve le dernier tour à annuler, le même que dans tout le journal, sans tout lire", async () => {
    const attendu = lastUndoableTurn(journal.map(versJournal));
    const fin = await finDuJournal(db, "s", dernier);
    expect(lastUndoableTurn(fin.map(versJournal))).toEqual(attendu);
    expect(base.compte.lues).toBeLessThan(30);
  });

  it("remonte plus haut quand les derniers tours sont déjà annulés, un par un", async () => {
    for (let n = 0; n < 12; n++) {
      const attendu = lastUndoableTurn(journal.map(versJournal))!;
      const trouve = lastUndoableTurn((await finDuJournal(db, "s", dernier)).map(versJournal));
      expect(trouve).toEqual(attendu);
      ajouter("system", "player", { undo_turn: { event_ids: attendu.eventIds } });
    }
  });

  it("une partie courte se lit en entier, une fois", async () => {
    journal = journal.slice(0, 6);
    base.compte.lues = 0;
    expect(await finDuJournal(db, "s", () => false)).toHaveLength(6);
    expect(base.compte.lues).toBe(6);
  });
});
