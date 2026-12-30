import { beforeEach, describe, expect, it, vi } from "vitest";
import { ref, rangerLesFaits, fait, type FaitNarrable } from "@/src/core/plume/fait";

vi.mock("server-only", () => ({}));
let journal: { id: string; seq: number; kind: string; actor: string; payload: unknown }[] = [];
let panne = false;
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "sess" }));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignTableSettingsRaw: async () => ({ world_seed: 7, recit: { personne: "vous", registre_plume: "sobre" } }) }));
vi.mock("@/src/server/repos/sessions", () => ({
  nextEventSeq: async () => journal.length + 1,
  listRecentEventsByKinds: async () => {
    if (panne) throw new Error("base muette");
    return [...journal].reverse();
  },
  insertSessionEvent: async (_s: unknown, e: { seq: number; kind: string; actor: string; payload: unknown }) => void journal.push({ id: `e${e.seq}`, ...e }),
}));
import { raconterLeCombat } from "./combatRaconte";

const AUBE = ref("participant:pj", "Aube", { estLePersonnage: true });
const LOUP = ref("participant:l", "Loup");
const evenement = (kind: string, acteur: typeof AUBE, cible: typeof AUBE, plus: Record<string, unknown> = {}) => {
  const types: FaitNarrable[] = [];
  const ligne = fait(types, { sorte: "coup", acteur, cible, moyen: { cle: "slashing", nom: "Hache" }, issue: "echec", mesures: { total: 9, dd: 15 }, texte: `${acteur.nom} rate (9 contre CA 15).` });
  journal.push({ id: `e${journal.length + 1}`, seq: journal.length + 1, kind, actor: "system", payload: { facts: [ligne], types: rangerLesFaits(types, [ligne]), ...plus } });
};
const dits = () => journal.filter((e) => (e.payload as { source?: string }).source === "combat_raconte").map((e) => e.payload as { combat_de: string; texte: string });
const raconter = () => raconterLeCombat({} as never, { campaignId: "c" });

beforeEach(() => {
  journal = [];
  panne = false;
});

describe("raconterLeCombat (V4-313)", () => {
  it("raconte le geste et le tour des autres en un texte, à la personne de la partie", async () => {
    evenement("roll", AUBE, LOUP);
    evenement("rule_application", LOUP, AUBE, { source: "npc_turns" });
    await raconter();
    expect(dits()).toHaveLength(1);
    expect(dits()[0]!.combat_de).toBe("e1");
    expect(dits()[0]!.texte).toMatch(/vous|votre/i);
    expect(dits()[0]!.texte).not.toMatch(/\d|[{}[\]]/);
  });

  it("un tour repris ne redit rien : seule la suite se raconte, sous le même geste", async () => {
    evenement("roll", AUBE, LOUP);
    await raconter();
    await raconter();
    expect(dits()).toHaveLength(1);
    evenement("rule_application", LOUP, AUBE, { source: "npc_turns" });
    await raconter();
    expect(dits().map((d) => d.combat_de)).toEqual(["e1", "e1"]);
  });

  it("un geste sans fait de combat n'écrit rien, et une panne ne casse pas le tour", async () => {
    journal.push({ id: "e1", seq: 1, kind: "roll", actor: "player", payload: { facts: ["Aube ouvre la porte."] } });
    await raconter();
    expect(journal).toHaveLength(1);
    const erreur = vi.spyOn(console, "error").mockImplementation(() => {});
    panne = true;
    await expect(raconter()).resolves.toBeUndefined();
    expect(erreur).toHaveBeenCalled();
  });
});
