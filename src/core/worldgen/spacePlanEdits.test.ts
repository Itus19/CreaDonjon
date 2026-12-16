import { describe, expect, it } from "vitest";
import { zSpacePlanBlockData } from "../schemas/blocks/spacePlan";
import { drawSpacePlan } from "./spacePlan";
import { applyPlanEdits, editsForSpace, withEdit, MAIN_SPACE_KEY, type PlanEdit } from "./spacePlanEdits";
import { spaceTemplateFor } from "./spaceTemplates";

const input = { template: spaceTemplateFor({ name: "La salle commune" }), roomId: "salle", exits: [{ to: "dehors" }], wealth: "correcte" as const, seed: 11 };
const tiré = () => drawSpacePlan(input);

describe("les retouches d'un plan (V3.2-124)", () => {
  it("sans retouche, le plan est celui du tirage", () => {
    expect(applyPlanEdits(tiré(), []).plan).toEqual(tiré());
  });

  it("un objet posé se retrouve à la visite suivante, à la même place", () => {
    const pose: PlanEdit = { kind: "add", id: "bourse-de-garin", landmark: "la bourse de Garin", x: 2, y: 3, w: 0.5, d: 0.5 };
    let block = zSpacePlanBlockData.parse({ __v: 1, spaces: {} });
    block = withEdit(block, "salle", pose);
    // Visite suivante : nouveau tirage (identique) + retouches relues du bloc.
    const plan = applyPlanEdits(tiré(), editsForSpace(block, "salle")).plan;
    expect(plan.furniture.find((f) => f.id === "bourse-de-garin")).toMatchObject({ x: 2, y: 3, landmark: "la bourse de Garin", cover: "none", blocksSight: false });
  });

  it("déplace un meuble", () => {
    const comptoir = tiré().furniture.find((f) => f.landmark === "le comptoir")!;
    const plan = applyPlanEdits(tiré(), [{ kind: "move", id: comptoir.id, x: 0, y: 0 }]).plan;
    expect(plan.furniture.find((f) => f.id === comptoir.id)).toMatchObject({ x: 0, y: 0, w: comptoir.w, d: comptoir.d });
  });

  it("retire un meuble", () => {
    const table = tiré().furniture.find((f) => f.landmark === "une table")!;
    const plan = applyPlanEdits(tiré(), [{ kind: "remove", id: table.id }]).plan;
    expect(plan.furniture.some((f) => f.id === table.id)).toBe(false);
  });

  it("un meuble brisé ne protège plus et ne cache plus rien", () => {
    const cheminee = drawSpacePlan({ ...input, features: ["la cheminée"] }).furniture.find((f) => f.landmark === "la cheminée")!;
    const plan = applyPlanEdits(drawSpacePlan({ ...input, features: ["la cheminée"] }), [{ kind: "break", id: cheminee.id }]).plan;
    expect(plan.furniture.find((f) => f.id === cheminee.id)).toMatchObject({ broken: true, cover: "none", blocksSight: false });
  });

  it("V4-187 — une flamme soufflée : le chandelier reste, sans lumière", () => {
    const nef = { ...input, template: spaceTemplateFor({ name: "La nef" }) };
    const chandelier = drawSpacePlan(nef).furniture.find((f) => f.landmark === "un chandelier")!;
    expect(chandelier.light).toMatchObject({ open: true });
    const plan = applyPlanEdits(drawSpacePlan(nef), [{ kind: "snuff", id: chandelier.id }]).plan;
    const apres = plan.furniture.find((f) => f.id === chandelier.id)!;
    expect(apres.light).toBeUndefined();
    expect(apres).toMatchObject({ x: chandelier.x, y: chandelier.y });
  });

  it("ignore, en le disant, une retouche qui vise un meuble absent ou sort de la pièce", () => {
    const base = tiré();
    const { plan, ignored } = applyPlanEdits(base, [
      { kind: "remove", id: "inexistant-1" },
      { kind: "add", id: "trop-loin", landmark: "un coffre", x: base.width, y: 0, w: 1, d: 1 },
    ]);
    expect(plan).toEqual(base);
    expect(ignored).toHaveLength(2);
  });

  it("applique les retouches dans l'ordre : un objet posé puis retiré a disparu", () => {
    const { plan } = applyPlanEdits(tiré(), [
      { kind: "add", id: "coffre", landmark: "un coffre", x: 1, y: 1, w: 1, d: 0.5 },
      { kind: "remove", id: "coffre" },
    ]);
    expect(plan.furniture.some((f) => f.id === "coffre")).toBe(false);
  });

  it("range les retouches par espace, l'espace principal du lieu à part", () => {
    let block = zSpacePlanBlockData.parse({ __v: 1, spaces: {} });
    block = withEdit(block, MAIN_SPACE_KEY, { kind: "remove", id: "un-arbre-1" });
    block = withEdit(block, "cave", { kind: "remove", id: "un-tonneau-1" });
    expect(editsForSpace(block, MAIN_SPACE_KEY)).toEqual([{ kind: "remove", id: "un-arbre-1" }]);
    expect(editsForSpace(block, "cave")).toEqual([{ kind: "remove", id: "un-tonneau-1" }]);
    expect(editsForSpace(block, "grenier")).toEqual([]);
    expect(() => zSpacePlanBlockData.parse(block)).not.toThrow();
  });

  it("refuse une clé d'espace qui n'est ni une pièce ni l'espace principal", () => {
    expect(() => zSpacePlanBlockData.parse({ __v: 1, spaces: { "Pas Une Clé": [] } })).toThrow();
  });
});
