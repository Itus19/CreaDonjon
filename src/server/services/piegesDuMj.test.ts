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
vi.mock("@/src/server/services/pieges", () => ({ lireLeBlocDesPieges: vi.fn(async () => null), apprendreDuPiege: vi.fn(), subirUnPiege: vi.fn() }));

import { jouerUnGesteDePiege, vueDesPiegesDuMj, zCorpsDePiege } from "./piegesDuMj";
import { isCampaignGm } from "@/src/server/repos/campaigns";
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
});
