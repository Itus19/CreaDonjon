import { beforeEach, describe, expect, it, vi } from "vitest";
import { ref, rangerLesFaits, fait, type FaitNarrable } from "@/src/core/plume/fait";

vi.mock("server-only", () => ({}));
let journal: { id: string; seq: number; kind: string; actor: string; payload: unknown }[] = [];
let panne = false;
let violence: Record<string, unknown> = {};
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "sess" }));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignTableSettingsRaw: async () => ({ world_seed: 7, recit: { personne: "vous", registre_plume: "sobre", ...violence } }) }));
vi.mock("@/src/server/repos/sessions", () => ({
  nextEventSeq: async () => journal.length + 1,
  listRecentEventsByKinds: async () => {
    if (panne) throw new Error("base muette");
    return [...journal].reverse();
  },
  insertSessionEvent: async (_s: unknown, e: { seq: number; kind: string; actor: string; payload: unknown }) => void journal.push({ id: `e${e.seq}`, ...e }),
}));
const lignesLues = vi.fn(async () => [{ id: "l", entity_id: null, rule_key: "wolf", label: "Loup", form: null }]);
vi.mock("@/src/server/repos/combats", () => ({ listCombatParticipantsByIds: () => lignesLues() }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypesForEntities: async () => [] }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => null, putSceneState: async () => {} }));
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
  violence = {};
  lignesLues.mockClear();
});

describe("raconterLeCombat (V4-313)", () => {
  it("raconte le geste et le tour des autres en un texte, à la personne de la partie", async () => {
    evenement("roll", AUBE, LOUP);
    evenement("rule_application", LOUP, AUBE, { source: "npc_turns" });
    await raconter();
    expect(dits()).toHaveLength(1);
    expect(dits()[0]!.combat_de).toBe("e1");
    // Une tournure seule peut ne s'adresser à personne (« Le coup part bien trop large. ») : on en lit huit.
    for (let tour = 1; tour < 8; tour++) {
      evenement("roll", AUBE, LOUP);
      evenement("rule_application", LOUP, AUBE, { source: "npc_turns" });
      await raconter();
    }
    const lus = dits().map((d) => d.texte);
    expect(lus).toHaveLength(8);
    expect(lus.join(" ")).toMatch(/vous|votre/i);
    for (const texte of lus) expect(texte).not.toMatch(/\d|[{}[\]]|(?<!\p{L})(?:tu|ton|ta)(?!\p{L})/iu);
  });

  it("au cran cru, un coup qui abat se dit là où il porte ; les fiches ne se lisent que là (V4-390)", async () => {
    const abat = { issue: "reussite" as const, mesures: { total: 19, dd: 13, degats: 12, part_pv: 0.9 } };
    const jouer = async (plus: Partial<FaitNarrable>) => {
      journal = [];
      const types: FaitNarrable[] = [];
      const ligne = fait(types, { sorte: "coup", acteur: AUBE, cible: LOUP, moyen: { cle: "slashing", nom: "Hache" }, texte: "Aube touche.", issue: "echec", ...plus });
      const chute = "Loup : 0 PV.";
      if (plus.issue) fait(types, { sorte: "pv", cible: LOUP, mesures: { degats: 12, part_pv: 0.9 }, circonstances: ["a_zero"], texte: chute });
      journal.push({ id: "e1", seq: 1, kind: "roll", actor: "player", payload: { facts: [ligne, chute], types: rangerLesFaits(types, [ligne, chute]) } });
      await raconter();
      return dits()[0]!.texte;
    };
    expect(await jouer(abat)).not.toMatch(/gorge|ventre/);
    expect(lignesLues).not.toHaveBeenCalled();
    violence = { violence_crue: true, ton_violence: "raw" };
    expect(await jouer(abat)).toMatch(/gorge|ventre/);
    expect(lignesLues).toHaveBeenCalledTimes(1);
    await jouer({});
    expect(lignesLues).toHaveBeenCalledTimes(1);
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
