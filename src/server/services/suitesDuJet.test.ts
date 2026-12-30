import { beforeEach, describe, expect, it, vi } from "vitest";

const { apres, noter, ca, pistes } = vi.hoisted(() => ({ apres: vi.fn(), noter: vi.fn(), ca: vi.fn(), pistes: vi.fn() }));
vi.mock("@/src/server/services/apresTour", () => ({ jouerApresTour: apres }));
vi.mock("@/src/server/services/suitesAuJournal", () => ({ noterLesSuites: noter }));
vi.mock("@/src/server/services/checkClues", () => ({ revealAcFromAttack: ca }));
vi.mock("@/src/server/services/intrigues", () => ({ ouvrirQuetesDIntrigue: pistes }));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "seance" }));

import { jouerLesSuitesDuJet } from "./suitesDuJet";

type Tour = Parameters<typeof jouerLesSuitesDuJet>[1];
const tour = (intent: Record<string, unknown>, surcharge: Record<string, unknown> = {}, check?: Record<string, unknown>) =>
  ({ record: { kind: "roll", eventId: "ev", facts: ["le jet"], detail: { intent, ...(check ? { check } : {}) } }, changes: [], hints: [], ignored: [], time: null, narration: null, chained: null, ...surcharge }) as unknown as Tour;
const jouer = (t: Tour) => jouerLesSuitesDuJet({} as never, t, { campaignId: "c", world: { id: "w", slug: "monde" }, locale: "fr", callerId: "u", entityId: "pj", sansRecit: false });

beforeEach(() => {
  apres.mockReset().mockImplementation(async (_s: unknown, p: { result: Tour }) => void p.result.record.facts.push("un indice"));
  ca.mockReset().mockResolvedValue(true);
  pistes.mockReset().mockResolvedValue(["une piste"]);
});

describe("jouerLesSuitesDuJet (V4-242)", () => {
  it("un test encaissé joue les suites du tour, avec sa phrase et son jet", async () => {
    const rendu = await jouer(tour({ kind: "skill_check", action_id: "investigation", text: "je fouille le bureau" }, { sceneARelire: true }));
    expect(apres).toHaveBeenCalledTimes(1);
    expect(apres.mock.calls[0]![1]).toMatchObject({ text: "je fouille le bureau", eventId: "ev", sessionId: "seance", sceneARelire: true, negociation: null });
    expect(rendu.record.facts).toEqual(["le jet", "un indice"]);
  });

  it("une attaque qui touche attend ses dégâts : la CA se retient tout de suite, le reste une seule fois", async () => {
    await jouer(tour({ kind: "weapon_attack", text: "j'attaque" }, { chained: { kind: "weapon_damage" } }));
    expect(ca).toHaveBeenCalledTimes(1);
    expect(apres).not.toHaveBeenCalled();
    await jouer(tour({ kind: "weapon_damage", text: "j'attaque" }));
    expect(apres).toHaveBeenCalledTimes(1);
  });

  it("V4-303 : ce que le monde a fait part au journal, jamais en double à l'écran", async () => {
    const duMonde = { faits: ["Fin du jour 2 : la soif coûte 1 niveau d'Épuisement."], types: [] };
    const fini = await jouer(tour({ kind: "skill_check", action_id: "stealth", text: "j'attends" }, { duMonde }));
    expect(apres.mock.calls[0]![1]).toMatchObject({ duMonde });
    const enchaine = await jouer(tour({ kind: "weapon_attack", text: "j'attaque" }, { duMonde, chained: { kind: "weapon_damage" } }));
    expect(noter.mock.calls.at(-1)![1]).toMatchObject({ eventId: "ev", ...duMonde });
    for (const rendu of [fini, enchaine]) expect(rendu).not.toHaveProperty("duMonde");
  });

  it("un jet d'initiative n'a pas de suites", async () => {
    await jouer(tour({ kind: "initiative", text: "j'attaque" }));
    expect(apres).not.toHaveBeenCalled();
  });

  it("les indices d'intrigue vus en chemin ne partent jamais à l'écran, et ouvrent leur quête même avant les dégâts", async () => {
    const indicesRemarques = [{ seed: 3, text: "un sceau brisé" }];
    const fini = await jouer(tour({ kind: "skill_check", action_id: "stealth", text: "j'entre sans bruit" }, { indicesRemarques, sceneARelire: true }));
    expect(apres.mock.calls[0]![1]).toMatchObject({ indicesRemarques });
    const enchaine = await jouer(tour({ kind: "weapon_attack", text: "j'attaque" }, { indicesRemarques, chained: { kind: "weapon_damage" } }));
    expect(pistes).toHaveBeenCalledTimes(1);
    expect(enchaine.record.facts).toContain("une piste");
    for (const rendu of [fini, enchaine]) {
      expect(rendu).not.toHaveProperty("indicesRemarques");
      expect(rendu).not.toHaveProperty("sceneARelire");
      expect(JSON.stringify(rendu)).not.toContain("sceau brisé");
    }
  });

  it("une négociation de quête passe sa marge ; un autre jet, non", async () => {
    await jouer(tour({ kind: "skill_check", action_id: "persuasion", text: "je veux 50 po" }, {}, { total: 18, dc: 15 }));
    expect(apres.mock.calls[0]![1]).toMatchObject({ negociation: { marge: 3 } });
    await jouer(tour({ kind: "skill_check", action_id: "athletics", text: "je veux 50 po" }, {}, { total: 18, dc: 15 }));
    expect(apres.mock.calls[1]![1]).toMatchObject({ negociation: null });
  });

  it("une suite impossible ne retire rien au jet", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    apres.mockRejectedValue(new Error("base injoignable"));
    expect((await jouer(tour({ kind: "skill_check", action_id: "perception", text: "j'écoute" }))).record.facts).toEqual(["le jet"]);
  });
});
