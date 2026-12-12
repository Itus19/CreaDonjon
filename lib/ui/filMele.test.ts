import { describe, expect, it } from "vitest";
import type { RemoteFeedMessage, WaitingEntry } from "@/src/core/remote/feed";
import type { EntreeJournal } from "./ecranBataille";
import { dernierMessage, melerFil, nonLusDuFil, quiOnAttend } from "./filMele";

function m(id: string, seq: number, quand: string, extra: Partial<RemoteFeedMessage> = {}): RemoteFeedMessage {
  return { id, seq, voice: "gm", authorUserId: "mj", authorName: "MJ", mine: false, text: `message ${id}`, secret: null, awaiting: [], rollRequestId: null, roll: null, createdAt: quand, ...extra };
}
function e(id: string, quand: string): EntreeJournal {
  return { id, quand, texte: `événement ${id}`, marque: "jet" };
}

describe("melerFil", () => {
  it("mêle les messages et les événements du combat dans l'ordre du temps", () => {
    const fil = melerFil([m("m1", 1, "2026-12-12T10:00:00Z"), m("m2", 2, "2026-12-12T10:10:00Z")], [e("c1", "2026-12-12T10:05:00Z"), e("c2", "2026-12-12T10:20:00Z")]);
    expect(fil.map((x) => x.id)).toEqual(["m1", "c1", "m2", "c2"]);
    expect(fil.map((x) => x.kind)).toEqual(["message", "combat", "message", "combat"]);
  });
  it("à la même seconde, le message passe avant l'événement", () => {
    const fil = melerFil([m("m1", 1, "2026-12-12T10:00:00Z")], [e("c1", "2026-12-12T10:00:00Z")]);
    expect(fil.map((x) => x.id)).toEqual(["m1", "c1"]);
  });
  it("n'affiche qu'une fois un jet que le fil du combat et celui de la table rapportent tous deux", () => {
    const fil = melerFil([m("r1", 3, "2026-12-12T10:00:00Z")], [e("r1", "2026-12-12T10:00:00Z"), e("c1", "2026-12-12T10:01:00Z")]);
    expect(fil.map((x) => `${x.kind}:${x.id}`)).toEqual(["message:r1", "combat:c1"]);
  });
  it("un fil vide reste vide", () => {
    expect(melerFil([], [])).toEqual([]);
  });
});

describe("nonLusDuFil", () => {
  const fil = [m("a", 1, "t", { mine: true }), m("b", 2, "t"), m("c", 3, "t")];
  it("compte les messages des autres posés après le dernier vu", () => {
    expect(nonLusDuFil(fil, 1)).toBe(2);
    expect(nonLusDuFil(fil, 2)).toBe(1);
    expect(nonLusDuFil(fil, 3)).toBe(0);
  });
  it("ne compte jamais ses propres messages", () => {
    expect(nonLusDuFil([m("a", 5, "t", { mine: true })], 0)).toBe(0);
  });
});

describe("dernierMessage", () => {
  it("rend le dernier mot d'une autre personne, avec son auteur", () => {
    const d = dernierMessage([m("a", 1, "t", { text: "avant" }), m("b", 2, "t", { text: "après", authorName: "Bruna" }), m("c", 3, "t", { mine: true, text: "moi" })]);
    expect(d).toEqual({ auteur: "Bruna", texte: "après", seq: 2 });
  });
  it("saute une réponse de jet, sans texte", () => {
    const d = dernierMessage([m("a", 1, "t", { text: "avant" }), m("b", 2, "t", { text: "", roll: { requestId: "r", label: "Perception", natural: 4, total: 9, byHand: false } })]);
    expect(d?.seq).toBe(1);
  });
  it("rend null quand personne d'autre n'a écrit", () => {
    expect(dernierMessage([m("a", 1, "t", { mine: true })])).toBeNull();
    expect(dernierMessage([])).toBeNull();
  });
});

describe("quiOnAttend", () => {
  const w = (userId: string, name: string, reason: WaitingEntry["reason"]): WaitingEntry => ({ userId, name, reason });
  it("nomme ceux dont la table attend un jet ou une réponse, pas ceux qui attendent le MJ", () => {
    expect(quiOnAttend([w("1", "Lyra", "must_roll"), w("2", "Bruna", "waits_for_gm"), w("3", "Maëlle", "must_reply")])).toEqual(["Lyra", "Maëlle"]);
  });
  it("rend une liste vide quand personne n'est attendu", () => {
    expect(quiOnAttend([w("2", "Bruna", "waits_for_gm")])).toEqual([]);
  });
});
