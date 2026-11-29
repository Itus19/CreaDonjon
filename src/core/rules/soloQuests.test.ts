import { describe, expect, it } from "vitest";
import type { QuestBlockData } from "../schemas/blocks/quest";
import type { JournalEvent } from "./turnUndo";
import {
  construireQueteProposee,
  etatDesOffres,
  offresEnAttente,
  recompensesSelonEnjeu,
  repondreALOffre,
  reponseDansLaPhrase,
  validerNouvelleQuete,
  validerOffreExistante,
} from "./soloQuests";

const quete = (patch: Partial<QuestBlockData> = {}): QuestBlockData => ({
  __v: 1,
  state: "not_started",
  giver: { kind: "entity", id: "mira" },
  objectives: [{ id: "o1", text: "Retrouver l'anneau", done: false }],
  rewards: [],
  prerequisites: [],
  ...patch,
});

describe("validerNouvelleQuete", () => {
  const proposition = { giverId: "mira", title: "L'anneau perdu", objectives: ["Retrouver l'anneau", "Le rapporter à Mira"], stakes: "modeste" as const };

  it("accepte une quête dont le donneur est présent", () => {
    const v = validerNouvelleQuete(proposition, { presentIds: ["mira", "grelin"], titresConnus: [] });
    expect(v).toEqual({ ok: true, title: "L'anneau perdu", objectives: ["Retrouver l'anneau", "Le rapporter à Mira"] });
  });

  it("refuse une quête dont le donneur n'est pas présent", () => {
    expect(validerNouvelleQuete(proposition, { presentIds: ["grelin"], titresConnus: [] })).toEqual({ ok: false, raison: "donneur_absent" });
  });

  it("refuse une quête sans étape ou sans titre", () => {
    expect(validerNouvelleQuete({ ...proposition, objectives: ["  "] }, { presentIds: ["mira"], titresConnus: [] })).toEqual({ ok: false, raison: "sans_etape" });
    expect(validerNouvelleQuete({ ...proposition, title: " " }, { presentIds: ["mira"], titresConnus: [] })).toEqual({ ok: false, raison: "sans_titre" });
  });

  it("refuse une quête qui existe déjà sous ce titre, sans tenir compte des accents ni de la casse", () => {
    expect(validerNouvelleQuete({ ...proposition, title: "l'ANNEAU perdu" }, { presentIds: ["mira"], titresConnus: ["L'anneau perdu"] })).toEqual({ ok: false, raison: "deja_connue" });
  });

  it("garde cinq étapes au plus", () => {
    const v = validerNouvelleQuete({ ...proposition, objectives: ["a", "b", "c", "d", "e", "f"] }, { presentIds: ["mira"], titresConnus: [] });
    expect(v.ok && v.objectives).toEqual(["a", "b", "c", "d", "e"]);
  });
});

describe("validerOffreExistante", () => {
  it("propose une quête du wiki pas commencée dont le donneur est là", () => {
    expect(validerOffreExistante(quete(), ["mira"])).toEqual({ ok: true });
  });
  it("refuse si le donneur est absent, ou sans donneur", () => {
    expect(validerOffreExistante(quete(), ["grelin"])).toEqual({ ok: false, raison: "donneur_absent" });
    expect(validerOffreExistante(quete({ giver: null }), ["mira"])).toEqual({ ok: false, raison: "donneur_absent" });
  });
  it("refuse une quête déjà commencée ou finie", () => {
    expect(validerOffreExistante(quete({ state: "in_progress" }), ["mira"])).toEqual({ ok: false, raison: "deja_commencee" });
  });
});

describe("recompensesSelonEnjeu", () => {
  it("chiffre l'XP selon l'enjeu et le niveau, jamais l'IA, et jamais d'or", () => {
    expect(recompensesSelonEnjeu("modeste", 1)).toEqual([{ id: "recompense-xp", text: "30 XP", grant: { kind: "xp", amount: 30 } }]);
    // Niveau 3 : 2 700 - 900 = 1 800 PX vers le niveau 4 ; un grand enjeu en vaut la moitié.
    expect(recompensesSelonEnjeu("grand", 3).map((r) => r.grant)).toEqual([{ kind: "xp", amount: 900 }]);
    expect(recompensesSelonEnjeu("serieux", 3).map((r) => r.grant)).toEqual([{ kind: "xp", amount: 450 }]);
  });
  it("donne toujours un peu d'XP, même au niveau 20", () => {
    expect(recompensesSelonEnjeu("modeste", 20)[0]?.grant).toEqual({ kind: "xp", amount: 5000 });
  });
});

describe("construireQueteProposee", () => {
  it("pose une quête pas commencée, son donneur et ses étapes non cochées", () => {
    let n = 0;
    const data = construireQueteProposee({ title: "L'anneau perdu", objectives: ["Retrouver l'anneau"] }, { giverId: "mira", rewards: [], newId: () => `id-${++n}` });
    expect(data).toEqual({ __v: 1, state: "not_started", giver: { kind: "entity", id: "mira" }, objectives: [{ id: "id-1", text: "Retrouver l'anneau", done: false }], rewards: [], prerequisites: [] });
  });
});

describe("reponseDansLaPhrase", () => {
  it.each([
    ["J'accepte.", "accept"],
    ["D'accord, je m'en charge", "accept"],
    ["Marché conclu !", "accept"],
    ["Je refuse poliment.", "refuse"],
    ["Non merci, sans moi.", "refuse"],
    ["Je n'accepte pas", "refuse"],
    ["Je décline l'offre", "refuse"],
    ["Je bois ma bière", null],
    ["J'accepte la quête « L'anneau perdu ».", "accept"],
  ])("%s → %s", (phrase, attendu) => {
    expect(reponseDansLaPhrase(phrase)).toBe(attendu);
  });
});

describe("repondreALOffre", () => {
  it("accepter fait passer la quête en cours", () => {
    expect(repondreALOffre(quete(), "accept")).toEqual({ ok: true, data: quete({ state: "in_progress" }) });
  });
  it("refuser la laisse pas commencée : elle pourra être reproposée", () => {
    expect(repondreALOffre(quete(), "refuse")).toEqual({ ok: true, data: quete() });
  });
  it("on ne répond pas à une quête déjà commencée", () => {
    expect(repondreALOffre(quete({ state: "in_progress" }), "accept")).toEqual({ ok: false, raison: "pas_en_attente" });
  });
});

const ev = (id: string, seq: number, kind: string, payload: Record<string, unknown>, actor = "system"): JournalEvent => ({ id, seq, kind, actor, payload });
const offre = (id: string, seq: number, blockId: string, title = "L'anneau perdu") =>
  ev(id, seq, "world_update", { quest_offer: { block_id: blockId, entity_id: `e-${blockId}`, title, giver_name: "Mira", objectives: ["Retrouver l'anneau"], reward_text: null } });
const reponse = (id: string, seq: number, blockId: string, decision: "accepted" | "refused") =>
  ev(id, seq, "world_update", { quest_change: { block_id: blockId, entity_id: `e-${blockId}`, title: "L'anneau perdu", from: "not_started", to: decision === "accepted" ? "in_progress" : "not_started", decision } });

describe("etatDesOffres et offresEnAttente", () => {
  it("une offre sans réponse est en attente, puis acceptée ou refusée", () => {
    const journal = [offre("a", 1, "q1"), offre("b", 2, "q2"), reponse("c", 3, "q2", "refused")];
    expect(etatDesOffres(journal)).toEqual(new Map([["a", "en_attente"], ["b", "refusee"]]));
    expect(offresEnAttente(journal).map((o) => o.blockId)).toEqual(["q1"]);
    expect(etatDesOffres([...journal, reponse("d", 4, "q1", "accepted")]).get("a")).toBe("acceptee");
  });

  it("une réponse défaite par « Annuler ce tour » rend l'offre de nouveau en attente", () => {
    const journal = [offre("a", 1, "q1"), ev("p", 2, "player_action", {}, "player"), reponse("c", 3, "q1", "accepted"), ev("u", 4, "system", { undo_turn: { event_ids: ["p", "c"] } })];
    expect(etatDesOffres(journal).get("a")).toBe("en_attente");
    expect(offresEnAttente(journal).map((o) => o.blockId)).toEqual(["q1"]);
  });

  it("une offre défaite disparaît", () => {
    const journal = [offre("a", 1, "q1"), ev("u", 2, "system", { undo_turn: { event_ids: ["a"] } })];
    expect(etatDesOffres(journal).size).toBe(0);
    expect(offresEnAttente(journal)).toEqual([]);
  });

  it("une quête reproposée après un refus redevient en attente", () => {
    const journal = [offre("a", 1, "q1"), reponse("b", 2, "q1", "refused"), offre("c", 3, "q1")];
    expect(etatDesOffres(journal)).toEqual(new Map([["a", "refusee"], ["c", "en_attente"]]));
    expect(offresEnAttente(journal).map((o) => o.eventId)).toEqual(["c"]);
  });
});
