import { describe, expect, it } from "vitest";
import { batimentsDesLieux, espacesDesRues, type LieuARaccorder } from "./lieuxDuPlan";
import { planDeVille } from "./planDeVille";

/** V3.2-131 — les lieux du wiki prennent un bâtiment du plan ; les rues deviennent des espaces. */

const plan = planDeVille({ seed: 11, population: 8_000, townFeatures: { walls: true, plaza: true, temple: true, citadel: true } });

const lieux: LieuARaccorder[] = [
  { id: "temple-de-l-aube", type: "temple" },
  { id: "chaudron", type: "inn" },
  { id: "forge-de-bram", type: "workshop" },
  { id: "caserne", type: "barracks" },
  { id: "maison-de-lysa", type: null },
  { id: "halle", type: "market" },
];

describe("batimentsDesLieux", () => {
  it("chaque lieu reçoit un bâtiment, et aucun bâtiment n'a deux lieux", () => {
    const beaucoup: LieuARaccorder[] = Array.from({ length: 150 }, (_, i) => ({ id: `lieu-${i}`, type: i % 3 === 0 ? "tavern" : null }));
    const r = batimentsDesLieux(plan, beaucoup, 11);
    expect(r.size).toBe(150);
    const cles = [...r.values()].map((b) => `${b.ward}:${b.building}`);
    expect(new Set(cles).size).toBe(150);
    for (const b of r.values()) expect(plan.wards[b.ward]!.buildings[b.building]).toBeDefined();
  });

  it("le genre du lieu choisit son quartier : le temple au temple, la caserne chez les militaires ou au château", () => {
    const r = batimentsDesLieux(plan, lieux, 11);
    expect(plan.wards[r.get("temple-de-l-aube")!.ward]!.kind).toBe("temple");
    expect(["military", "castle", "gate"]).toContain(plan.wards[r.get("caserne")!.ward]!.kind);
    expect(["craftsmen", "slum", "gate"]).toContain(plan.wards[r.get("forge-de-bram")!.ward]!.kind);
    expect(plan.wards[r.get("chaudron")!.ward]!.withinCity).toBe(true);
  });

  it("un lieu ajouté plus tard ne déplace aucun lieu déjà placé", () => {
    const avant = batimentsDesLieux(plan, lieux, 11);
    const apres = batimentsDesLieux(plan, [...lieux, { id: "temple-du-soir", type: "temple" }, { id: "auberge-2", type: "inn" }], 11);
    for (const [id, b] of avant) expect(apres.get(id)).toEqual(b);
  });

  it("le même appel rend le même résultat, et deux lieux du même genre ne prennent pas le même bâtiment", () => {
    expect(batimentsDesLieux(plan, lieux, 11)).toEqual(batimentsDesLieux(plan, lieux, 11));
    const deux = batimentsDesLieux(plan, [{ id: "a", type: "temple" }, { id: "b", type: "temple" }], 11);
    expect(deux.get("a")).not.toEqual(deux.get("b"));
  });
});

describe("espacesDesRues", () => {
  it("découpe chaque rue en espaces d'au plus 40 m, aux identifiants stables, et la place en est un", () => {
    const espaces = espacesDesRues(plan);
    const rues = espaces.filter((e) => e.template === "rue");
    expect(rues.length).toBeGreaterThan(plan.streets.length - 1);
    for (const e of rues) expect(e.length).toBeLessThanOrEqual(40.001);
    expect(new Set(espaces.map((e) => e.id)).size).toBe(espaces.length);
    expect(espaces.filter((e) => e.template === "place")).toHaveLength(1);
    expect(espacesDesRues(plan)).toEqual(espaces);
  });

  it("un bâtiment sait sur quel espace de rue il donne", async () => {
    const { rueDevant } = await import("./lieuxDuPlan");
    const espaces = espacesDesRues(plan);
    const r = batimentsDesLieux(plan, lieux, 11);
    const b = r.get("chaudron")!;
    const devant = rueDevant(plan, espaces, b);
    expect(espaces.map((e) => e.id)).toContain(devant.id);
  });
});
