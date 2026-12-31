import { describe, expect, it } from "vitest";
import type { RetoucheDeVille } from "../../schemas/blocks/mapEdits";
import { batimentsDesLieux } from "../ville/lieuxDuPlan";
import { planDeVille } from "../ville/planDeVille";
import { vueDeVilleConnue, vueDeVilleEntiere } from "../ville/vueDeVille";
import { batimentAuPoint, retoucherLePlan } from "./ville";

const plan = planDeVille({ seed: 11, population: 8_000, townFeatures: { walls: true, plaza: true, temple: true, citadel: true } });
const lieux = [
  { id: "chaudron", name: "Le Chaudron", type: "inn" as const },
  { id: "forge", name: "La Forge", type: "workshop" as const },
];
const commun = { palier: "ville" as const, jour: 1, annee: 300 };
const milieu = (forme: readonly { x: number; y: number }[]) => ({ x: forme.reduce((s, p) => s + p.x, 0) / forme.length, y: forme.reduce((s, p) => s + p.y, 0) / forme.length });
const places = (r = retoucherLePlan(plan, [])) => batimentsDesLieux(r.plan, lieux, 11, undefined, r);
const auPlan = (...r: RetoucheDeVille[]) => retoucherLePlan(plan, r);
const libre = plan.wards.flatMap((w) => w.buildings).find((b) => ![...places().values()].some((x) => plan.wards[x.ward]!.buildings[x.building] === b))!;

describe("le plan retouché", () => {
  it("sans retouche, c'est le plan tiré ; avec, il ne le modifie jamais", () => {
    const avant = JSON.stringify(plan);
    auPlan({ ...commun, id: "abcd", op: "batiment-raser", cible: milieu(libre) }, { ...commun, id: "efgh", op: "porte-retirer", cible: plan.wall!.gates[0]! });
    expect([JSON.stringify(plan), auPlan().plan === plan]).toEqual([avant, true]);
  });

  it("épingle un lieu dans le bâtiment choisi ; un autre lieu ne bouge que s'il y était", () => {
    const r = auPlan({ ...commun, id: "abcd", op: "lieu-epingler", cible: milieu(libre), valeur: { entity: { kind: "entity", id: "forge" } } });
    expect(places(r).get("forge")).toEqual(batimentAuPoint(plan, milieu(libre)));
    expect(places(r).get("chaudron")).toEqual(places().get("chaudron"));
  });

  it("raser une maison ne fait déménager personne", () => {
    const r = auPlan({ ...commun, id: "abcd", op: "batiment-raser", cible: milieu(libre) });
    expect(r.orphelines).toEqual([]);
    expect([...places(r)]).toEqual([...places()]);
  });

  it("un bâtiment posé n'accueille un lieu que si on l'y épingle", () => {
    const loin = { x: plan.radius * 0.9, y: plan.radius * 0.9 };
    const pose: RetoucheDeVille = { ...commun, id: "abcd", op: "batiment-ajouter", cible: loin, valeur: { w: 12, d: 9, angle: 30 } };
    const r = auPlan(pose);
    const [cle] = r.poses;
    expect([...places(r).values()].map((b) => `${b.ward}:${b.building}`)).not.toContain(cle);
    const epingle = auPlan(pose, { ...commun, id: "efgh", op: "lieu-epingler", cible: loin, valeur: { entity: { kind: "entity", id: "forge" } } });
    const b = places(epingle).get("forge")!;
    expect(`${b.ward}:${b.building}`).toBe(cle);
  });

  it("pose un mur, y perce une porte, puis abat la muraille", () => {
    const r = auPlan(
      { ...commun, id: "abcd", op: "mur-ajouter", cible: { points: [{ x: -900, y: 900 }, { x: 900, y: 900 }] } },
      { ...commun, id: "efgh", op: "porte-ajouter", cible: { x: 10, y: 903 } },
      { ...commun, id: "ijkl", op: "mur-retirer", cible: plan.wall!.shape[0]! }
    );
    expect(r.orphelines).toEqual([]);
    expect(r.plan.walls).toEqual([{ line: [{ x: -900, y: 900 }, { x: 900, y: 900 }], gates: [{ x: 10, y: 900 }] }]);
    expect(r.plan.wall).toBeNull();
  });

  it("rend orpheline une retouche qui ne trouve plus rien à quinze mètres", () => {
    const nulle = { x: 4_000, y: 4_000 };
    expect(auPlan({ ...commun, id: "abcd", op: "batiment-raser", cible: nulle }, { ...commun, id: "efgh", op: "mur-retirer", cible: nulle }, { ...commun, id: "ijkl", op: "porte-retirer", cible: nulle }).orphelines).toEqual(["abcd", "efgh", "ijkl"]);
  });

  it("la personne qui joue ne reçoit ni les bâtiments anonymes, ni un lieu épinglé qu'elle ignore", () => {
    const r = auPlan({ ...commun, id: "abcd", op: "lieu-epingler", cible: milieu(libre), valeur: { entity: { kind: "entity", id: "forge" } } });
    const connue = vueDeVilleConnue({ plan: r.plan, lieux, batiments: places(r), decouverts: new Set(["chaudron"]), ici: null, parcourus: [], rueIci: null });
    expect(connue.others).toBeUndefined();
    expect(JSON.stringify(connue)).not.toMatch(/forge/i);
    const entiere = vueDeVilleEntiere({ plan: r.plan, lieux, batiments: places(r) });
    expect(entiere.buildings).toHaveLength(2);
    expect(entiere.others!.length).toBeGreaterThan(100);
  });
});
