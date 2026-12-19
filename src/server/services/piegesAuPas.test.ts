import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/engineSigning", () => ({ readCombatTrapsForEngine: vi.fn(), springTrapForEngine: vi.fn() }));
vi.mock("@/src/server/repos/campaigns", () => ({ listCampaignCharacters: vi.fn() }));
vi.mock("@/src/server/repos/entityFacetDiscoveries", () => ({ listFacetDiscoveries: vi.fn(async () => new Map()) }));
vi.mock("@/src/server/services/campaigns", () => ({ getCampaign: vi.fn(async () => ({ id: "c", worldId: "w" })) }));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: vi.fn(async () => ({ entityId: "brann", entityName: "Brann" })) }));
vi.mock("@/src/server/services/obstaclesDuCombat", () => ({ lireObstacles: vi.fn(async () => []) }));
vi.mock("@/src/server/services/pieges", () => ({
  frapperAvecLePiege: vi.fn(async (_s: unknown, p: { victime: { kind: string } }) => [`frappe ${p.victime.kind}`]),
}));

import { piegesAuPas } from "./piegesAuPas";
import { readCombatTrapsForEngine, springTrapForEngine } from "@/src/server/services/engineSigning";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { frapperAvecLePiege } from "@/src/server/services/pieges";

const COMBAT = "9a1e2b7c-5d6e-4f90-8d4a-3f2b6c1e4c3b";
const BLOC = "5d6e8f90-3f2b-4c1e-8d4a-9a1e2b7c4c3b";
const supabase = {} as never;
const combat = { id: COMBAT, campaign_id: "c", status: "running" } as never;
const fosse = { id: "fosse-1", cle: "hidden-pit", palier: 1, piece: null, objet: null, etat: "arme", declenchements: 0, plan: { combatId: COMBAT, cases: [{ c: 2, r: 0 }] } };
const centre = (c: number) => ({ x: c * 1.5 + 0.75, y: 0.75 });
const ligne = (entity_id: string | null, label: string) => ({ id: "l1", entity_id, label, rule_key: entity_id ? null : "goblin", pos_x: centre(4).x, pos_y: 0.75 }) as never;
const pas = (l: ReturnType<typeof ligne>, de = 0) => piegesAuPas(supabase, { campaignId: "c", combat, ligne: l, avant: centre(de), apres: centre(4), userId: "u" });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(readCombatTrapsForEngine).mockResolvedValue([{ block_id: BLOC, entity_id: "lieu", version: 4, data: { __v: 1, traps: [fosse] } }]);
  vi.mocked(listCampaignCharacters).mockResolvedValue([{ campaign_id: "c", entity_id: "brann", user_id: "joueuse", is_pc: true }]);
});

describe("V4-96 — un piège du plan joue au pas, écran du MJ fermé (lecture et écriture signées)", () => {
  it("le pas d'une joueuse qui traverse la fosse armée la déclenche : état d'après signé, cases montrées, sauvegarde du serveur", async () => {
    expect(await pas(ligne("brann", "Brann"))).toEqual(["frappe pj"]);
    const ecrit = vi.mocked(springTrapForEngine).mock.calls[0]![1];
    expect(ecrit).toMatchObject({ campaignId: "c", combatId: COMBAT, blockId: BLOC, expectedVersion: 4, trap: { id: "fosse-1", etat: "inerte", declenchements: 1 }, obstacles: [{ c: 2, r: 0, k: "trap" }] });
  });

  it("repérée par la personne qui joue, la fosse est évitée ; rien n'est écrit", async () => {
    vi.mocked(listFacetDiscoveries).mockResolvedValueOnce(new Map([["lieu", new Set(["trap:fosse-1--fosse"])]]));
    expect(await pas(ligne("brann", "Brann"))).toEqual(["Brann évite Fosse cachée, repéré."]);
    expect(springTrapForEngine).not.toHaveBeenCalled();
  });

  it("une créature du MJ la déclenche par son bloc de stats ; un pas qui ne la touche pas ne fait rien", async () => {
    expect(await pas(ligne(null, "Gobelin"))).toEqual(["frappe ligne"]);
    vi.clearAllMocks();
    vi.mocked(readCombatTrapsForEngine).mockResolvedValue([{ block_id: BLOC, entity_id: "lieu", version: 4, data: { __v: 1, traps: [fosse] } }]);
    expect(await piegesAuPas(supabase, { campaignId: "c", combat, ligne: ligne(null, "Gobelin"), avant: centre(3), apres: centre(4), userId: "u" })).toEqual([]);
    expect(frapperAvecLePiege).not.toHaveBeenCalled();
  });

  it("sans lecture signée possible, le pas reste joué et aucun piège ne joue (et le journal du serveur le dit)", async () => {
    const erreur = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(readCombatTrapsForEngine).mockRejectedValue(new Error("clé absente"));
    expect(await pas(ligne("brann", "Brann"))).toEqual([]);
    expect(erreur).toHaveBeenCalled();
    erreur.mockRestore();
  });
});

describe("V4-118 (H13) — au pas, les tirages sans remise du piège sont gardés", () => {
  it("la seconde écriture signée porte l'état d'après et les tirages, à la version suivante", async () => {
    vi.mocked(frapperAvecLePiege).mockImplementationOnce(async (_s, p) => {
      expect(await p.garderLesTirages!({ "table:Rouages": 1 })).toBe(true);
      return ["frappe pj"];
    });
    expect(await pas(ligne("brann", "Brann"))).toEqual(["frappe pj"]);
    const seconde = vi.mocked(springTrapForEngine).mock.calls[1]![1];
    expect(seconde).toMatchObject({ blockId: BLOC, expectedVersion: 5, trap: { id: "fosse-1", etat: "inerte", declenchements: 1, tirages: { "table:Rouages": 1 } } });
  });

  it("une écriture refusée rend `false` et le dit au journal, sans arrêter le pas", async () => {
    const erreur = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(springTrapForEngine).mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("40001"));
    vi.mocked(frapperAvecLePiege).mockImplementationOnce(async (_s, p) => {
      expect(await p.garderLesTirages!({ "table:Rouages": 1 })).toBe(false);
      return ["frappe pj"];
    });
    expect(await pas(ligne("brann", "Brann"))).toEqual(["frappe pj"]);
    expect(erreur).toHaveBeenCalled();
    erreur.mockRestore();
  });
});
