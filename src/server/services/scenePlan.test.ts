import { describe, expect, it, vi } from "vitest";
import type { SceneState } from "@/src/core/rules/scene";
import { clueSpot } from "@/src/core/rules/searchReach";
import type { SpacePlan } from "@/src/core/worldgen/spacePlan";

vi.mock("server-only", () => ({}));
const { indicesAPortee, indicesRemarques, motsDeLaPiece } = await import("./scenePlan");
type PlanDuLieu = Parameters<typeof indicesAPortee>[0];

/**
 * V3.2-126 — Ce que la fouille atteint et ce que la Perception passive
 * remarque, sur un plan et une scène posés à la main (aucune base).
 */

const glyph = { char: "#", ink: "#8a7f6e", ground: "#1c1a17" };
/** Une salle de 15 × 6 m, un seul repère : l'indice s'y pose forcément. */
const plan: SpacePlan = {
  width: 15,
  depth: 6,
  exits: [{ to: "dehors", side: "south", at: 1, width: 1.5 }],
  furniture: [{ id: "le-comptoir-1", landmark: "le comptoir", x: 1, y: 0, w: 3, d: 1, blocksSight: false, cover: "half", glyph }],
  unplaced: [],
};
const lu = (more: Partial<PlanDuLieu> = {}): PlanDuLieu => ({
  plan,
  ignored: [],
  rooms: [],
  spaceKey: "@lieu",
  spaces: ["@lieu"],
  exposure: "indoor",
  seed: 9,
  marks: [{ id: "intrigue-3-lettre", dc: 12, text: "Une lettre froissée." }],
  ...more,
});
const scene = (at: { x: number; y: number }, lighting: SceneState["lighting"] = "bright") =>
  ({ locationId: "taverne", lighting, positions: { locationId: "taverne", room: null, at: { pj: at } } }) as unknown as SceneState;
const sens = { passive: 14, darkvision: 0, light: null };

describe("la fouille dans la pièce (V3.2-126)", () => {
  it("l'indice se pose sur le seul repère", () => {
    expect(clueSpot(plan, 9, "intrigue-3-lettre").landmark).toBe("le comptoir");
  });

  it("« ici » atteint l'indice à côté, pas à 10 m", () => {
    expect(indicesAPortee(lu(), scene({ x: 2.5, y: 2 }), { pcId: "pj", scope: "here" })).toEqual([{ id: "intrigue-3-lettre", landmark: "le comptoir" }]);
    expect(indicesAPortee(lu(), scene({ x: 12.5, y: 2 }), { pcId: "pj", scope: "here" })).toEqual([]);
    expect(indicesAPortee(lu(), scene({ x: 12.5, y: 2 }), { pcId: "pj", scope: "room" })).toHaveLength(1);
  });

  it("sans position à jour, rien ne borne la fouille", () => {
    const ailleurs = { ...scene({ x: 1, y: 1 }), positions: { locationId: "autre", room: null, at: { pj: { x: 1, y: 1 } } } } as SceneState;
    expect(indicesAPortee(lu(), ailleurs, { pcId: "pj", scope: "here" })).toBeNull();
  });

  it("un indice rangé dans une autre pièce n'est jamais atteint d'ici", () => {
    expect(indicesAPortee(lu({ spaceKey: "cave", spaces: ["cave"] }), scene({ x: 2.5, y: 2 }), { pcId: "pj", scope: "room" })).toHaveLength(1);
    expect(indicesAPortee(lu({ spaceKey: "@lieu", spaces: ["cave"] }), scene({ x: 2.5, y: 2 }), { pcId: "pj", scope: "room" })).toEqual([]);
  });

  it("le nom de la pièce où l'on est fait fouiller toute la pièce", () => {
    const enCave = { locationId: "t", room: { locationId: "t", name: "Cave voûtée" } } as unknown as SceneState;
    expect(motsDeLaPiece(enCave)).toContain("Cave voûtée");
  });
});

describe("la Perception passive dans la pièce", () => {
  it("de jour, dedans, la pénombre gêne : la porte n'éclaire que son seuil", () => {
    // Dedans de jour : pénombre (−5), sauf près de la porte. 14 − 5 < 12.
    expect(indicesRemarques(lu(), scene({ x: 4, y: 2 }), { pcId: "pj", sens })).toEqual([]);
  });

  it("dehors en plein jour, l'indice proche est remarqué", () => {
    expect(indicesRemarques(lu({ exposure: "outdoor" }), scene({ x: 4, y: 2 }), { pcId: "pj", sens })).toHaveLength(1);
  });

  it("une torche portée suffit, même la nuit", () => {
    const torche = { ...sens, light: { bright: 6, dim: 6 } };
    expect(indicesRemarques(lu(), scene({ x: 4, y: 2 }, "dark"), { pcId: "pj", sens: torche })).toHaveLength(1);
    expect(indicesRemarques(lu(), scene({ x: 4, y: 2 }, "dark"), { pcId: "pj", sens })).toEqual([]);
  });

  it("trop loin pour les sens : rien", () => {
    expect(indicesRemarques(lu({ exposure: "outdoor" }), scene({ x: 14.5, y: 5.5 }), { pcId: "pj", sens })).toEqual([]);
  });
});

describe("le tronçon de rue comme pièce (V3.2-163)", async () => {
  const { planDepuisBlocs, positionsAJour } = await import("./scenePlan");
  const { emptyScene } = await import("@/src/core/rules/scene");
  const rue = {
    townId: "ville",
    piece: "rue-3-1",
    template: "rue" as const,
    length: 28,
    neighbours: [
      { id: "rue-3-0", template: "rue" as const, direction: "nord" as const },
      { id: "place", template: "place" as const, direction: "sud" as const },
    ],
    doors: ["auberge", "repaire"],
    from: "auberge",
  };
  const dansLaRue = { ...emptyScene("ville"), street: rue };

  it("sur la ville, le plan est celui du tronçon : sa longueur, ses voisins et les portes qui y donnent", () => {
    const lu = planDepuisBlocs([], dansLaRue);
    expect(lu.spaceKey).toBe("rue-3-1");
    expect(lu.plan.width).toBe(28);
    expect(lu.plan.exits.map((e) => e.to).sort()).toEqual(["auberge", "place", "repaire", "rue-3-0"]);
    expect(lu.exposure).toBe("outdoor");
    expect(lu.marks).toEqual([]);
  });

  it("le personnage sort de la porte du lieu d'où il vient", () => {
    const lu = planDepuisBlocs([], dansLaRue);
    const { scene: posee, entry } = positionsAJour(dansLaRue, lu, "pj");
    expect(entry).toBe("auberge");
    const porte = lu.plan.exits.find((e) => e.to === "auberge")!;
    const pj = posee.positions!.at.pj!;
    const bord = porte.side === "north" ? pj.y : porte.side === "south" ? lu.plan.depth - pj.y : porte.side === "west" ? pj.x : lu.plan.width - pj.x;
    expect(bord).toBeLessThan(3);
  });

  it("dans un lieu de la ville, le tronçon gardé ne tient pas lieu de pièce", () => {
    const lu = planDepuisBlocs([], { ...dansLaRue, locationId: "auberge" });
    expect(lu.spaceKey).not.toBe("rue-3-1");
  });
});
