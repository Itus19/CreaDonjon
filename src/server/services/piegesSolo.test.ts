import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: vi.fn() }));
vi.mock("@/src/server/repos/entityFacetDiscoveries", () => ({ listFacetDiscoveries: vi.fn() }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypesForEntities: vi.fn() }));
vi.mock("@/src/server/services/blocks", () => ({ updateBlockContent: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/src/server/services/facetDiscoveries", () => ({ revealFacets: vi.fn(async (_s: unknown, p: { facets: string[] }) => ({ revealed: p.facets })) }));
vi.mock("@/src/server/services/afflictions", () => ({ MOTEUR_DES_AFFLICTIONS: { fiche: vi.fn(async () => ({ name: "Brann", hpMax: 20, speed: 9 })), appliquer: vi.fn() } }));
vi.mock("@/src/server/services/afflictionsEnBase", () => ({
  jouerLaConsequence: vi.fn(async () => []),
  porteursDeLaCampagne: vi.fn(async () => ({ porteurs: [{ cle: "pj", nom: "Brann", entityId: "pj", participant: null, estPj: true }], combatId: null })),
}));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: vi.fn() }));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: vi.fn(() => 0) } }));
vi.mock("@/src/server/services/campaigns", () => ({ getCampaign: vi.fn(async () => ({ id: "c", worldId: "w" })) }));
vi.mock("@/src/server/services/participantSave", () => ({
  loadMonsterBlocks: vi.fn(async () => ({ statBlock: { size: "Small" } })),
  targetSaveBonus: vi.fn(async () => ({ bonus: 2, dice: [], hint: null, situation: { avantage: "normal", bonus: 0, raisons: [] } })),
}));

import { piegesApresTour } from "./piegesSolo";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { updateBlockContent } from "@/src/server/services/blocks";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { jouerLaConsequence, porteursDeLaCampagne } from "@/src/server/services/afflictionsEnBase";
import { MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { serverRng } from "@/src/server/services/rng";
import { facetteDuPiege } from "@/src/core/rules/pieges";
import { piegeSrd } from "@/src/core/rules/piegesSrd";
import { ABILITIES, SKILLS } from "@/src/core/rules/abilities";

const supabase = {} as never;
const base = { campaignId: "c", callerId: "u", entityId: "pj", eventId: "ev" };

const bloc = (traps: unknown[]) => [{ id: "b1", entity_id: "lieu", block_type: "traps", version: 3, display: {}, visibility_level: "gm", visibility_scope_id: null, data: { __v: 1, traps } }];
const aiguille = { id: "aiguille", cle: "poisoned-needle", palier: 1, piece: "Salle du trésor", objet: "coffre", etat: "arme", declenchements: 0 };
const fosse = { id: "fosse", cle: "hidden-pit", palier: 1, piece: "Salle du trésor", objet: null, etat: "arme", declenchements: 0 };

const ctx = {
  entityId: "pj",
  entityName: "Brann",
  activeEffects: [],
  inventoryData: { items: [{ id: "i1", ref: { kind: "rule", key: "spikes-iron" }, qty: 1 }] },
  sheet: {
    size: { value: "medium" },
    savingThrows: Object.fromEntries(ABILITIES.map((a) => [a, { mod: 0, dice: [] }])),
    skills: Object.fromEntries(SKILLS.map((s) => [s, { mod: 0 }])),
  },
};

const facettesDeLAiguille = piegeSrd("poisoned-needle")!.detection.map((d) => facetteDuPiege("aiguille", d.id));

const ecrit = () => vi.mocked(updateBlockContent).mock.calls.map((c) => (c[1] as { data: { traps: { id: string; etat: string }[] } }).data.traps);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(serverRng.nextInt).mockImplementation(() => 0);
  vi.mocked(getSceneState).mockResolvedValue({ locationId: "lieu", room: { locationId: "lieu", name: "salle du tresor" } } as never);
  vi.mocked(listFacetDiscoveries).mockResolvedValue(new Map());
  vi.mocked(resolveCharacterActionContext).mockResolvedValue(ctx as never);
  vi.mocked(listBlocksByTypesForEntities).mockResolvedValue(bloc([aiguille, fosse]) as never);
});

describe("V4-96 — les pièges au tour solo", () => {
  it("ouvrir un coffre piégé sans l'avoir fouillé déclenche l'aiguille : sauvegarde du serveur, dégâts et poison", async () => {
    const faits = await piegesApresTour(supabase, { ...base, text: "J'ouvre le coffre avec mon couteau.", aBouge: false });
    // Le d20 du serveur : 1, raté contre DD 11 ; le 1d10 : 1.
    expect(serverRng.nextInt).toHaveBeenCalled();
    const c = vi.mocked(jouerLaConsequence).mock.calls[0]![1].consequence;
    expect(c.degats).toEqual([{ porteur: "pj", montant: 1, type: "poison" }]);
    expect(c.poser).toHaveLength(1);
    expect(c.poser[0]).toMatchObject({ bearer: "pj", conditions: ["poisoned"], ruleKey: "piege-poisoned-needle" });
    expect(faits.join(" ")).toMatch(/Constitution 1 contre DD 11 : raté/);
    expect(faits.join(" ")).toMatch(/Empoisonné/);
    expect(ecrit()[0]!.find((t) => t.id === "aiguille")!.etat).toBe("inerte");
    expect(vi.mocked(revealFacets).mock.calls[0]![1].facets).toEqual(["trap:aiguille--declenche"]);
  });

  it("avec la clef, rien ne se déclenche", async () => {
    expect(await piegesApresTour(supabase, { ...base, text: "J'ouvre le coffre avec la clef du gardien.", aBouge: false })).toEqual([]);
    expect(jouerLaConsequence).not.toHaveBeenCalled();
  });

  it("une sauvegarde réussie : la moitié des dégâts, pas de poison", async () => {
    vi.mocked(serverRng.nextInt).mockImplementation((n: number) => n - 1); // d20 = 20, 1d10 = 10
    await piegesApresTour(supabase, { ...base, text: "je force le coffre", aBouge: false });
    const c = vi.mocked(jouerLaConsequence).mock.calls[0]![1].consequence;
    expect(c.degats).toEqual([{ porteur: "pj", montant: 5, type: "poison" }]);
    expect(c.poser).toEqual([]);
  });

  it("désarmer sans avoir rien remarqué : la même réponse qu'en l'absence de piège, aucune écriture", async () => {
    const faits = await piegesApresTour(supabase, { ...base, text: "je désarme le piège du coffre", aBouge: false });
    expect(faits).toEqual([expect.stringContaining("ne trouve rien à neutraliser ici")]);
    vi.mocked(listBlocksByTypesForEntities).mockResolvedValue(bloc([{ ...aiguille, piece: "ailleurs" }]) as never);
    expect(await piegesApresTour(supabase, { ...base, text: "je désarme le piège du coffre", aBouge: false })).toEqual(faits);
    vi.mocked(listBlocksByTypesForEntities).mockResolvedValue([]);
    expect(await piegesApresTour(supabase, { ...base, text: "je désarme le piège du coffre", aBouge: false })).toEqual(faits);
    expect(updateBlockContent).not.toHaveBeenCalled();
  });

  it("désarmer l'aiguille remarquée : un échec la déclenche, une réussite la neutralise", async () => {
    vi.mocked(listFacetDiscoveries).mockResolvedValue(new Map([["lieu", new Set(["trap:aiguille--aiguille"])]]));
    const rate = await piegesApresTour(supabase, { ...base, text: "je désarme l'aiguille", aBouge: false });
    expect(rate[0]).toMatch(/échoue .* déclenche le piège/);
    expect(jouerLaConsequence).toHaveBeenCalledTimes(1);
    vi.clearAllMocks();
    vi.mocked(serverRng.nextInt).mockImplementation(() => 19);
    const reussi = await piegesApresTour(supabase, { ...base, text: "je désarme l'aiguille", aBouge: false });
    expect(reussi[0]).toMatch(/réussit/);
    expect(ecrit()[0]!.find((t) => t.id === "aiguille")!.etat).toBe("neutralise");
    expect(jouerLaConsequence).not.toHaveBeenCalled();
  });

  it("entrer dans la pièce sur la fosse cachée : 1d6 contondants, sans sauvegarde ; remarquée, on l'évite", async () => {
    const faits = await piegesApresTour(supabase, { ...base, text: "j'entre dans la salle du trésor", aBouge: true });
    expect(vi.mocked(jouerLaConsequence).mock.calls[0]![1].consequence.degats).toEqual([{ porteur: "pj", montant: 1, type: "bludgeoning" }]);
    expect(faits[0]).toMatch(/Brann subit le piège \(fosse cachée/);
    vi.clearAllMocks();
    vi.mocked(listFacetDiscoveries).mockResolvedValue(new Map([["lieu", new Set(["trap:fosse--fosse"])]]));
    expect(await piegesApresTour(supabase, { ...base, text: "j'avance", aBouge: true })).toEqual([]);
  });

  it("caler une pointe de fer dans la fosse remarquée la neutralise", async () => {
    vi.mocked(listFacetDiscoveries).mockResolvedValue(new Map([["lieu", new Set(["trap:fosse--fosse"])]]));
    const faits = await piegesApresTour(supabase, { ...base, text: "je cale une pointe de fer sous le couvercle", aBouge: false });
    expect(faits[0]).toMatch(/neutralise fosse cachée/);
    expect(ecrit()[0]!.find((t) => t.id === "fosse")!.etat).toBe("neutralise");
  });

  it("une pièce sans piège et une phrase sans geste : rien, sans lire la fiche", async () => {
    vi.mocked(listBlocksByTypesForEntities).mockResolvedValue([]);
    expect(await piegesApresTour(supabase, { ...base, text: "j'ouvre le coffre", aBouge: true })).toEqual([]);
    expect(resolveCharacterActionContext).not.toHaveBeenCalled();
    expect(MOTEUR_DES_AFFLICTIONS.appliquer).not.toHaveBeenCalled();
  });

  it("en solo, la pierre qui roule balaie aussi la créature du combat, puis s'arrête contre un mur", async () => {
    const pierre = { id: "pierre", cle: "rolling-stone", palier: 11, piece: "Salle du trésor", objet: null, etat: "arme", declenchements: 0 };
    vi.mocked(listBlocksByTypesForEntities).mockResolvedValue(bloc([pierre]) as never);
    const gobelin = { id: "l-gob", entity_id: null, label: "Gobelin", rule_key: "goblin", conditions: [] };
    vi.mocked(porteursDeLaCampagne).mockResolvedValue({
      porteurs: [
        { cle: "pj", nom: "Brann", entityId: "pj", participant: null, estPj: true },
        { cle: "participant:l-gob", nom: "Gobelin", entityId: null, participant: gobelin as never, estPj: false },
      ],
      combatId: "combat",
    });
    const faits = await piegesApresTour(supabase, { ...base, text: "j'entre dans la salle du trésor", aBouge: true });
    const frappes = vi.mocked(jouerLaConsequence).mock.calls.map((c) => c[1].consequence.degats[0]?.porteur);
    expect(frappes).toEqual(["pj", "participant:l-gob"]);
    expect(faits.at(-1)).toBe("Pierre qui roule finit sa course contre un mur.");
    expect(ecrit().at(-1)!.find((t) => t.id === "pierre")).toMatchObject({ etat: "inerte", arrete: true });
  });

  it("V4-242 : le jet déjà lancé pour ce geste sert de test, sans second dé ; un crochetage raté laisse l'objet fermé", async () => {
    vi.mocked(listFacetDiscoveries).mockResolvedValue(new Map([["lieu", new Set(facettesDeLAiguille)]]) as never);
    const detail = { intent: { kind: "skill_check", action_id: "sleight_of_hand" }, check: { total: 25, verdict: "success" } };
    const faits = await piegesApresTour(supabase, { ...base, text: "je désarme l'aiguille", aBouge: false, detail });
    expect(faits[0]).toMatch(/réussit à désarmer/);
    expect(serverRng.nextInt).not.toHaveBeenCalled();

    vi.mocked(jouerLaConsequence).mockClear();
    const rate = { ...detail, check: { total: 4, verdict: "fail" } };
    expect(await piegesApresTour(supabase, { ...base, text: "je crochète le coffre", aBouge: false, detail: rate })).toEqual([]);
    expect(jouerLaConsequence).not.toHaveBeenCalled();
  });
});
