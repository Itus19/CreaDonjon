import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { PolitiqueDuLieu } from "@/src/core/economie/politiques";
import { emptyScene, enterScene, zSceneState, type SceneState } from "@/src/core/rules/scene";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";

/** V4-88 — la base est simulée : une ville du monde d'essai, où le MJ règle le commerce. */
const base = { scene: null as SceneState | null, pages: 0, catalogue: 0 };

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => base.scene,
  putSceneState: async (_s: unknown, p: { state: SceneState }) => void (base.scene = zSceneState.parse(p.state) as SceneState),
}));
vi.mock("@/src/server/services/marche", async () => {
  const { MONDE_ESSAI: monde } = await import("@/src/core/worldgen/history/mondeEssai");
  const { commerceDuMonde } = await import("@/src/core/economie/prix");
  return { marchesDe: async () => ({ world: monde, commerce: commerceDuMonde(monde, undefined), siteDeLaPage: new Map() }) };
});
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => ({ rulesetId: "r" }) }));
vi.mock("@/src/server/services/fabrication", () => ({ catalogueDesObjets: async () => (base.catalogue++, ["backpack", "tent", "sack"].map((cle) => ({ cle, type: "item", nom: cle, noms: [cle] }))) }));
vi.mock("@/src/server/services/resolvedRuleset", () => ({ resolveEquipmentCost: async (_s: unknown, _r: string, cles: string[]) => Object.fromEntries(cles.map((c) => [c, { quantity: 2, unit: "gp" }])) }));
vi.mock("@/src/server/services/promotion", () => ({ promoteToEntity: async () => ({ ok: true, entity: { id: `pnj-${++base.pages}` } }) }));
vi.mock("@/src/server/services/npcSheet", () => ({ giveNpcSheet: async () => ({ ok: true }), giveNpcGear: async () => ({ ok: true }) }));
vi.mock("@/src/server/services/reputation", () => ({ lireLaReserveDeRumeurs: async () => null }));
vi.mock("@/src/server/services/tableSettings", () => ({ readGameSeed: async () => 42 }));
vi.mock("@/src/server/services/voyage", () => ({ pageDeLaVille: async () => null }));

const { ddPourLeMarcheNoir, marcheNoirApresTour } = await import("./marcheNoir");
const supabase = {} as SupabaseClient<Database>;
const SITE = MONDE_ESSAI.sites[0]!;

function enVille(policies: PolitiqueDuLieu[], grip = 0): SceneState {
  const regime = { grip } as unknown as NonNullable<SceneState["life"]>["regime"];
  const vide = { ...emptyScene("place", { day: 20, hour: 10, minute: 0 }), life: { locationId: "place", placeType: "tavern", settlement: { ...SITE.settlement, siteId: SITE.id, policies }, workers: [], agenda: [], regime: grip === 0 ? null : regime, computed: [], news: [] } as unknown as SceneState["life"] };
  return enterScene(enterScene(vide, { entityId: "pj" }), { entityId: "tavernier" });
}
const INTERDIT: PolitiqueDuLieu[] = [{ policy: "ban", family: "cloth" }];
const dd = (phrase = "Je cherche le marché noir") => ddPourLeMarcheNoir(supabase, { worldId: "w", campaignId: "c", entityId: "pj", phrase });
const tour = (recherche: Parameters<typeof marcheNoirApresTour>[1]["recherche"], text = "Je cherche le marché noir") => marcheNoirApresTour(supabase, { worldId: "w", campaignId: "c", callerId: "u", entityId: "pj", locale: "fr", text, recherche });

beforeEach(() => Object.assign(base, { scene: enVille(INTERDIT), pages: 0, catalogue: 0 }));

describe("chercher le marché noir — V4-88", () => {
  it("la compétence suit la phrase ; une autre phrase, un combat ou la route ne cherchent rien", async () => {
    expect(await dd()).toMatchObject({ competence: "investigation", dc: expect.any(Number) });
    expect(await dd("Je demande au tavernier s'il connaît un receleur")).toMatchObject({ competence: "persuasion" });
    expect(await dd("Je cherche le marché")).toBeNull();
    base.scene = { ...enVille(INTERDIT), activeCombatId: "x" };
    expect(await dd()).toBeNull();
  });

  it("trouvé : une vraie personne entre dans la scène, avec ce que la loi retire des étals", async () => {
    const r = await tour("reussie");
    expect(base.pages).toBe(1);
    const contact = base.scene!.contactsDuMilieu![0]!;
    expect(base.scene!.present.map((p) => p.entityId)).toContain(contact.entityId);
    expect(contact.objets!.liste).toHaveLength(3);
    expect(r.facts.join(" ")).toContain(`${contact.nom} propose : `);
    expect(await dd()).toBe("connu");
  });

  it("une recherche ratée et une ville sans marché noir répondent la même chose, une fois par jour", async () => {
    const ratee = await tour("ratee");
    expect(await dd()).toBe("deja");
    base.scene = enVille([]);
    const vide = await tour("reussie");
    expect(vide).toEqual(ratee);
    expect(base.pages).toBe(0);
    base.scene = { ...base.scene!, time: { ...base.scene!.time, day: 21 } };
    expect(await dd()).toMatchObject({ dc: expect.any(Number) });
  });

  it("on retourne voir quelqu'un sans jet, sans page de plus ; ses objets changent au mois suivant", async () => {
    await tour("reussie");
    const contact = base.scene!.contactsDuMilieu![0]!;
    base.scene = { ...base.scene!, present: base.scene!.present.filter((p) => p.entityId !== contact.entityId) };
    const r = await tour(null, `Je retourne voir ${contact.nom}`);
    expect(r.facts[0]).toContain(contact.nom);
    expect(base.scene!.present.map((p) => p.entityId)).toContain(contact.entityId);
    expect([base.pages, base.catalogue]).toEqual([1, 1]);
    base.scene = { ...base.scene!, time: { ...base.scene!.time, day: 65 } };
    await tour("connu");
    expect([base.pages, base.catalogue]).toEqual([1, 2]);
  });
});
