import { beforeEach, describe, expect, it, vi } from "vitest";

const lire = vi.hoisted(() => ({ blocs: vi.fn(), savoir: vi.fn(), reveler: vi.fn(), noms: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypesForEntities: lire.blocs }));
vi.mock("@/src/server/repos/combats", () => ({ getCombatParticipantById: vi.fn(async () => ({ entity_id: "garde" })) }));
vi.mock("@/src/server/repos/entityFacetDiscoveries", () => ({ listFacetDiscoveries: vi.fn(async () => new Map()) }));
vi.mock("@/src/server/repos/npcKnowledge", () => ({ listNpcKnowledge: lire.savoir }));
vi.mock("@/src/server/repos/psyche", () => ({ listAttitudesTowardTarget: vi.fn(async () => []) }));
vi.mock("@/src/server/repos/worlds", () => ({ getWorldById: vi.fn(async () => ({ id: "m", slug: "m" })) }));
vi.mock("@/src/server/services/facetDiscoveries", () => ({ nameInventoryItems: lire.noms, revealFacets: lire.reveler }));

import { espritDuTour, espritsTouches } from "@/src/server/services/sortsSurLEsprit";
import { sansLesOublis, type KnowledgeFact } from "@/src/core/rules/npcKnowledge";

type Tour = Parameters<typeof espritDuTour>[1];
const tour = (effet: "concealed" | "mind" | "forget", text = "", scene = {}): Tour =>
  ({ touches: [{ id: "participant:p1", label: "Le garde", effet }], scene, campaignId: "c", worldId: "m", locale: "fr", pcId: "pj", callerId: "u", eventId: "evt", text }) as unknown as Tour;
const jouer = (t: Tour) => espritDuTour({} as Parameters<typeof espritDuTour>[0], t);
const fait = (facet: string | null, claim: string): KnowledgeFact => ({ knowerId: "garde", facet, claim, isTrue: true, source: "observation", toldById: null });

beforeEach(() => vi.clearAllMocks());

describe("les sorts sur l'esprit (V5-40)", () => {
  it("voir à travers une cape révèle l'objet dissimulé dessous, sans jet de fouille, lié au tour", async () => {
    lire.blocs.mockResolvedValue([
      { entity_id: "garde", block_type: "inventory", data: { __v: 1, containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 }, items: [{ id: "dague", label: "une dague", qty: 1, equipped: true, concealed: true }, { id: "cape", label: "une cape", qty: 1, equipped: true }] } },
    ]);
    lire.noms.mockImplementation(async (_: unknown, p: { items: { id: string; label: string }[] }) => p.items.map((i) => ({ id: i.id, name: i.label, qty: 1 })));
    const r = await jouer(tour("concealed"));
    expect(lire.reveler.mock.calls[0]![1]).toMatchObject({ entityId: "garde", facets: ["item:dague"], sourceEventId: "evt" });
    expect(r.faits[0]).toContain("une dague");
    expect(r.faits[0]).not.toContain("une cape,");
  });

  it("un souvenir effacé ne revient pas au rattrapage du monde", async () => {
    const su = [fait("item:epee", "porte une épée"), fait("deed:vol", "a volé la bourse du marchand"), fait("deed:feu", "a mis le feu à la grange")];
    lire.savoir.mockResolvedValue(su);
    const r = await jouer(tour("forget", "J'efface de sa mémoire le vol de la bourse"));
    // Le fait reste écrit : le rattrapage le croit su et ne le réécrit jamais ; qui lit la mémoire ne le trouve plus.
    expect(sansLesOublis(su, r.scene.oublis).map((f) => f.facet)).toEqual(["item:epee", "deed:feu"]);
    expect(r.faits[0]).not.toContain("volé");
    // Un deuxième sort en prend un autre.
    const encore = await jouer(tour("forget", "", r.scene));
    expect(sansLesOublis(su, encore.scene.oublis).map((f) => f.facet)).toEqual(["item:epee"]);
  });

  it("seules les cibles que le sort touche sont retenues", () => {
    expect(espritsTouches([{ action: "forget", who: "x" }, { action: "reveal", who: "y", what: "magic", range_m: 9 }], (id) => id)).toEqual([{ id: "x", label: "x", effet: "forget" }]);
  });
});
