import { describe, expect, it } from "vitest";
import { WORLD_EXPORT_FORMAT_VERSION, type WorldExport } from "../schemas/worldExport";
import { gameWorldCopy } from "./gameWorldCopy";

const monde: WorldExport = {
  formatVersion: WORLD_EXPORT_FORMAT_VERSION,
  world: { name: "Anteau", calendar: {} },
  ruleset: { kind: "official", baseSystem: "dnd_srd_52" },
  suggestedMode: "solo",
  entities: [
    { ref: "pj", entityKind: "character", name: "Ysolde", aliases: [], currentRevisionNumber: 1 },
    { ref: "pnj", entityKind: "character", name: "Borin", aliases: [], currentRevisionNumber: null },
    { ref: "ville", entityKind: "location", name: "Vellmar", aliases: [], currentRevisionNumber: null },
  ],
  blocks: [
    { ref: "b-pj", entityRef: "pj", blockType: "text", display: {}, data: {}, displayOrder: 0, visibilityLevel: "public" },
    { ref: "b-pnj", entityRef: "pnj", blockType: "text", display: {}, data: {}, displayOrder: 0, visibilityLevel: "gm" },
    { ref: "b-ville", entityRef: "ville", blockType: "text", display: {}, data: {}, displayOrder: 0, visibilityLevel: "public" },
  ],
  relations: [
    { sourceRef: "pj", targetRef: "ville", relationType: "located_in", visibilityLevel: "public" },
    { sourceRef: "pnj", targetRef: "ville", relationType: "located_in", visibilityLevel: "public" },
    { sourceRef: "pnj", targetRef: "pj", relationType: "knows", visibilityLevel: "gm" },
  ],
  mechanicalRevisions: [{ entityRef: "pj", revisionNumber: 1, mechanicalData: {}, changeNote: null }],
} as WorldExport;

describe("la copie du monde d'une partie (V3.2-89, ADR 0126)", () => {
  const copie = gameWorldCopy(monde, { name: "Ma partie", leaveOut: ["pj"] });

  it("porte le nom de la partie, pas « (copie) »", () => {
    expect(copie.world.name).toBe("Ma partie");
  });

  it("laisse les fiches de PJ, avec leurs blocs, leurs révisions et toute relation qui les touche", () => {
    expect(copie.entities.map((e) => e.ref)).toEqual(["pnj", "ville"]);
    expect(copie.blocks.map((b) => b.ref)).toEqual(["b-pnj", "b-ville"]);
    expect(copie.mechanicalRevisions).toEqual([]);
    expect(copie.relations).toEqual([{ sourceRef: "pnj", targetRef: "ville", relationType: "located_in", visibilityLevel: "public" }]);
  });

  it("garde tout le reste du wiki tel quel, secrets du MJ compris", () => {
    expect(copie.blocks.find((b) => b.ref === "b-pnj")?.visibilityLevel).toBe("gm");
    expect(gameWorldCopy(monde, { name: "Ma partie", leaveOut: [] })).toEqual({ ...monde, world: { ...monde.world, name: "Ma partie" } });
  });

  it("laisse les prix appris par le personnage de la partie source (V4-86)", () => {
    const appris = { ...monde.blocks[2], ref: "b-cours", blockType: "known_prices" } as WorldExport["blocks"][number];
    const avec = { ...monde, blocks: [...monde.blocks, appris] };
    expect(gameWorldCopy(avec, { name: "Ma partie", leaveOut: [] }).blocks.map((b) => b.ref)).toEqual(["b-pj", "b-pnj", "b-ville"]);
  });

  it("laisse les trouvailles et les pages d'espèces et de langues du personnage de la partie source (V4-76, V4-382)", () => {
    const bloc = (ref: string, entityRef: string, blockType: string) => ({ ...monde.blocks[2], ref, entityRef, blockType }) as WorldExport["blocks"][number];
    const avec: WorldExport = {
      ...monde,
      entities: [...monde.entities, { ref: "myrtille", entityKind: "item", name: "Myrtille", aliases: [], currentRevisionNumber: null }, { ref: "vrien", entityKind: "other", name: "Langue des Vriens", aliases: [], currentRevisionNumber: null }],
      blocks: [...monde.blocks, bloc("b-espece", "myrtille", "species"), bloc("b-trouvailles", "ville", "place_finds"), bloc("b-langue", "vrien", "language")],
    };
    const copie = gameWorldCopy(avec, { name: "Ma partie", leaveOut: [] });
    expect(copie.entities.map((e) => e.ref)).toEqual(["pj", "pnj", "ville"]);
    expect(copie.blocks.map((b) => b.ref)).toEqual(["b-pj", "b-pnj", "b-ville"]);
  });

  it("ne touche pas au monde source", () => {
    expect(monde.entities).toHaveLength(3);
    expect(monde.world.name).toBe("Anteau");
  });
});
