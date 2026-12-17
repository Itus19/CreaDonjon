import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/campaigns", () => ({ isCampaignGm: vi.fn(async () => false), listCampaignCharacters: vi.fn(async () => []) }));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: vi.fn(async () => false) }));
vi.mock("@/src/server/services/campaigns", () => ({ getCampaign: vi.fn(async () => ({ id: "c", worldId: "w" })) }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: vi.fn(async () => [{ id: "lieu", world_id: "w" }]) }));
vi.mock("@/src/server/repos/entityFacetDiscoveries", () => ({ listFacetDiscoveries: vi.fn(async () => new Map()) }));
vi.mock("@/src/server/services/blocks", () => ({ createBlockWithData: vi.fn(async () => ({ ok: true })), updateBlockContent: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: vi.fn() }));
vi.mock("@/src/server/services/facetDiscoveries", () => ({ revealFacets: vi.fn() }));
vi.mock("@/src/server/services/pieges", () => ({
  lireLeBlocDesPieges: vi.fn(async () => null),
  apprendreDuPiege: vi.fn(),
  ecrireLePiege: vi.fn(async () => true),
  frapperAvecLePiege: vi.fn(async (_s: unknown, p: { victime: { kind: string; ctx?: { entityName: string }; ligne?: { label: string } } }) => [
    `${p.victime.kind === "pj" ? p.victime.ctx!.entityName : p.victime.ligne!.label} tombe dans la fosse : 4 dégâts contondants.`,
  ]),
}));
vi.mock("@/src/server/repos/combats", () => ({ getActiveCombatForCampaign: vi.fn(async () => null), getCombatById: vi.fn(async () => null), listCombatParticipants: vi.fn(async () => []) }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksOfTypeForWorld: vi.fn(async () => []) }));
vi.mock("@/src/server/services/obstaclesDuCombat", () => ({ lireObstacles: vi.fn(async () => []), ecrireObstacles: vi.fn(async () => ({ ok: true, count: 1 })) }));

import { jouerUnGesteDePiege, vueDesPiegesDuMj, zCorpsDePiege } from "./piegesDuMj";
import { isCampaignGm, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { ecrireLePiege, frapperAvecLePiege, lireLeBlocDesPieges } from "@/src/server/services/pieges";
import { getActiveCombatForCampaign, listCombatParticipants } from "@/src/server/repos/combats";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { ecrireObstacles } from "@/src/server/services/obstaclesDuCombat";
import { listBlocksOfTypeForWorld } from "@/src/server/repos/blocks";
import { piegesDuCombat } from "./piegesDuMj";
import { createBlockWithData } from "@/src/server/services/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";

const supabase = {} as never;
const LIEU = "3f2b6c1e-8d4a-4c3b-9a1e-2b7c5d6e8f90";
const base = { campaignId: "c", userId: "u", locationId: LIEU };

beforeEach(() => vi.clearAllMocks());

describe("V4-96 — les pièges du MJ", () => {
  it("refuse une joueuse : ni lecture, ni geste", async () => {
    expect(await vueDesPiegesDuMj(supabase, base)).toBe("forbidden");
    expect(await jouerUnGesteDePiege(supabase, { ...base, geste: { kind: "poser", cle: "hidden-pit", palier: 1, piece: null, objet: null } })).toBe("forbidden");
    expect(createBlockWithData).not.toHaveBeenCalled();
  });

  it("valide le corps : un geste inconnu ou une clé en trop est refusé", () => {
    expect(zCorpsDePiege.safeParse({ locationId: LIEU, geste: { kind: "poser", cle: "hidden-pit", palier: 1, piece: "Couloir", objet: null } }).success).toBe(true);
    expect(zCorpsDePiege.safeParse({ locationId: LIEU, geste: { kind: "poser", cle: "hidden-pit", palier: 1, piece: null, objet: null, dd: 3 } }).success).toBe(false);
    expect(zCorpsDePiege.safeParse({ locationId: LIEU, geste: { kind: "detruire", trapId: "x" } }).success).toBe(false);
  });

  it("le MJ pose un piège : un bloc réservé au MJ, au premier niveau de la tranche ; un niveau sans palier est refusé", async () => {
    vi.mocked(isCampaignGm).mockResolvedValue(true);
    const r = await jouerUnGesteDePiege(supabase, { ...base, geste: { kind: "poser", cle: "hidden-pit", palier: 3, piece: "Couloir", objet: null } });
    expect(r).toEqual({ faits: ["Fosse cachée posé (Couloir)."] });
    const cree = vi.mocked(createBlockWithData).mock.calls[0]![1];
    expect(cree).toMatchObject({ blockType: "traps", visibilityLevel: "gm", data: { traps: [{ id: "hidden-pit-1", cle: "hidden-pit", palier: 1, piece: "Couloir", etat: "arme" }] } });
    expect(await jouerUnGesteDePiege(supabase, { ...base, geste: { kind: "poser", cle: "rolling-stone", palier: 3, piece: null, objet: null } })).toEqual({ erreur: expect.stringContaining("pas prévu") });
    expect(await jouerUnGesteDePiege(supabase, { ...base, geste: { kind: "poser", cle: "poisoned-needle", palier: 1, piece: null, objet: null } })).toEqual({ erreur: expect.stringContaining("objet") });
  });

  it("un lieu d'un autre monde est introuvable", async () => {
    vi.mocked(isCampaignGm).mockResolvedValue(true);
    vi.mocked(listEntitiesByIds).mockResolvedValueOnce([{ id: "lieu", world_id: "autre" }] as never);
    expect(await vueDesPiegesDuMj(supabase, base)).toBe("not_found");
  });

  describe("esquisse C — sur le plan de bataille", () => {
    const COMBAT = "9a1e2b7c-5d6e-4f90-8d4a-3f2b6c1e4c3b";
    const BRANN = "1c3b9a1e-2b7c-4d6e-8f90-3f2b6c1e8d4a";
    const fosse = { id: "fosse-1", cle: "hidden-pit", palier: 1, piece: null, objet: null, etat: "arme" as const, declenchements: 0, plan: { combatId: COMBAT, cases: [{ c: 2, r: 0 }] } };
    const bloc = () => ({ row: { id: "b", version: 3, display: {}, visibility_level: "gm", visibility_scope_id: null }, data: { __v: 1 as const, traps: [{ ...fosse }] } });
    beforeEach(() => {
      vi.mocked(isCampaignGm).mockResolvedValue(true);
      vi.mocked(lireLeBlocDesPieges).mockResolvedValue(bloc() as never);
    });

    const LIGNE_BRANN = "4c3b9a1e-2b7c-4d6e-8f90-3f2b6c1e8d4a";
    const LIGNE_GOBELIN = "2b7c5d6e-8f90-4c3b-9a1e-3f2b6c1e8d4a";
    const lignes = [
      { id: LIGNE_BRANN, entity_id: BRANN, label: "Brann", rule_key: null },
      { id: LIGNE_GOBELIN, entity_id: null, label: "Gobelin", rule_key: "goblin" },
    ];
    beforeEach(() => {
      vi.mocked(getActiveCombatForCampaign).mockResolvedValue({ id: COMBAT, campaign_id: "c" } as never);
      vi.mocked(listCombatParticipants).mockResolvedValue(lignes as never);
      vi.mocked(listCampaignCharacters).mockResolvedValue([{ campaign_id: "c", entity_id: BRANN, user_id: "joueuse", is_pc: true }]);
      vi.mocked(resolveCharacterActionContext).mockResolvedValue({ entityId: BRANN, entityName: "Brann" } as never);
    });

    it("un personnage joueur qui entre sur la fosse armée la subit ; ses cases rejoignent le plan de la table", async () => {
      const r = await jouerUnGesteDePiege(supabase, { ...base, geste: { kind: "passage", trapId: "fosse-1", participantId: LIGNE_BRANN } });
      expect(r).toMatchObject({ faits: ["Brann tombe dans la fosse : 4 dégâts contondants."], bloc: { id: "b", version: 3 } });
      expect(ecrireLePiege).toHaveBeenCalledOnce();
      expect(vi.mocked(ecrireObstacles).mock.calls[0]![1]).toMatchObject({ combatId: COMBAT, obstacles: [{ c: 2, r: 0, k: "trap" }] });
    });

    it("repérée par ce personnage, la fosse ne joue pas ; une créature du MJ qui y entre la déclenche, par son bloc de stats", async () => {
      vi.mocked(listFacetDiscoveries).mockResolvedValueOnce(new Map([[LIEU, new Set(["trap:fosse-1--fosse"])]]));
      expect(await jouerUnGesteDePiege(supabase, { ...base, geste: { kind: "passage", trapId: "fosse-1", participantId: LIGNE_BRANN } })).toMatchObject({ faits: ["Fosse cachée : repéré, Brann l'évite."] });
      expect(frapperAvecLePiege).not.toHaveBeenCalled();
      expect(await jouerUnGesteDePiege(supabase, { ...base, geste: { kind: "passage", trapId: "fosse-1", participantId: LIGNE_GOBELIN } })).toMatchObject({ faits: ["Gobelin tombe dans la fosse : 4 dégâts contondants."] });
      expect(vi.mocked(frapperAvecLePiege).mock.calls[0]![1].victime).toMatchObject({ kind: "ligne", ligne: { id: LIGNE_GOBELIN }, worldId: "w" });
    });

    it("Déclencher frappe un personnage joueur et une créature du combat, l'état d'après s'écrit une fois", async () => {
      const r = await jouerUnGesteDePiege(supabase, { ...base, geste: { kind: "declencher", trapId: "fosse-1", cibles: [BRANN, LIGNE_GOBELIN] } });
      expect(r).toMatchObject({ faits: ["Brann tombe dans la fosse : 4 dégâts contondants.", "Gobelin tombe dans la fosse : 4 dégâts contondants."] });
      expect(ecrireLePiege).toHaveBeenCalledOnce();
    });

    it("la pierre qui roule frappe encore au round suivant, puis s'arrête ; avant d'être déclenchée, elle ne roule pas", async () => {
      const pierre = { id: "pierre-1", cle: "rolling-stone", palier: 11, piece: null, objet: null, etat: "arme" as const, declenchements: 0 };
      vi.mocked(lireLeBlocDesPieges).mockResolvedValue({ ...bloc(), data: { __v: 1, traps: [pierre] } } as never);
      expect(await jouerUnGesteDePiege(supabase, { ...base, geste: { kind: "rouler", trapId: "pierre-1", cibles: [LIGNE_GOBELIN] } })).toEqual({ erreur: expect.stringContaining("ne roule pas") });
      const partie = { ...pierre, etat: "inerte" as const, declenchements: 1 };
      vi.mocked(lireLeBlocDesPieges).mockResolvedValue({ ...bloc(), data: { __v: 1, traps: [partie] } } as never);
      expect(await jouerUnGesteDePiege(supabase, { ...base, geste: { kind: "rouler", trapId: "pierre-1", cibles: [LIGNE_GOBELIN] } })).toMatchObject({ faits: ["Gobelin tombe dans la fosse : 4 dégâts contondants."] });
      expect(ecrireLePiege).not.toHaveBeenCalled();
      await jouerUnGesteDePiege(supabase, { ...base, geste: { kind: "arreter", trapId: "pierre-1" } });
      const { updateBlockContent } = await import("@/src/server/services/blocks");
      expect(vi.mocked(updateBlockContent).mock.calls.at(-1)![1].data).toMatchObject({ traps: [{ id: "pierre-1", arrete: true }] });
    });

    it("l'écran de bataille ne lit que les pièges posés sur ce combat", async () => {
      const autre = { ...fosse, id: "fosse-2", plan: { combatId: "5d6e8f90-3f2b-4c1e-8d4a-9a1e2b7c4c3b", cases: [] } };
      vi.mocked(listBlocksOfTypeForWorld).mockResolvedValue([{ entity_id: LIEU, entity_name: "Crypte", data: { __v: 1, traps: [fosse, autre] } }] as never);
      const { getCombatById } = await import("@/src/server/repos/combats");
      vi.mocked(getCombatById).mockResolvedValue({ id: COMBAT, campaign_id: "c" } as never);
      expect(await piegesDuCombat(supabase, { campaignId: "c", userId: "u", combatId: COMBAT })).toEqual({
        pieges: [{ id: "fosse-1", locationId: LIEU, lieu: "Crypte", nom: "Fosse cachée", etat: "arme", cases: [{ c: 2, r: 0 }], repere: false }],
      });
    });
  });
});
