import { describe, expect, it } from "vitest";
import type { FormulaNode } from "../formula/ast";
import type { SourcesChoisies } from "./profil";
import { magieDuMonde } from "./profil";
import type { CatalogueDeCompetences } from "./competences";
import type { DonDuJeu, DonsPortes } from "./dons";
import { pointsAPayer } from "./magie";
import { heuresPour } from "./pratique";
import { rechargeTrackers, trackersForRest } from "./resourceRecharge";
import { characterSheet } from "./sheet";

const NIVEAU: FormulaNode = { op: "ref", name: "class.level" };
const CATALOGUE: CatalogueDeCompetences = [
  { key: "t-canal", name: "Canal d'essai", family: "canal", roles: ["channeling"], resources: [{ key: "points", label: { fr: "Points" }, max: { op: "mul", args: [NIVEAU, { op: "num", value: 6 }] }, recharge: "long_rest", short_rest_amount: NIVEAU }] },
  { key: "t-feu", name: "Feu d'essai", family: "elements" },
];
const don = (d: Partial<DonDuJeu>): DonsPortes => [{ don: { key: "d", name: "Don d'essai", kind: "gift", cost: 1, ...d } as DonDuJeu }];
const fiche = (p: { canal?: number; feu?: number; magie?: SourcesChoisies | null; dons?: DonsPortes }) =>
  characterSheet(
    { species: "", classes: [], abilities: { assigned: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } }, featureKeys: [], heures: { "t-canal": heuresPour(p.canal ?? 0), "t-feu": heuresPour(p.feu ?? 0) } },
    { classes: {}, features: {}, competences: CATALOGUE, dons: p.dons ?? [], ...(magieDuMonde(p.magie === undefined ? { magie: "monde" } : p.magie) ? { magieDuMonde: true as const } : {}) },
    [],
    [],
  );
const reserve = (f: ReturnType<typeof fiche>) => f.resources.find((r) => r.key === "points");

describe("V5-30 — la réserve de qui canalise", () => {
  it("Canalisation 10 : 60 points, 10 rendus par un repos court, tous par un repos long", () => {
    const f = fiche({ canal: 10 });
    expect(reserve(f)).toMatchObject({ max: 60, short_rest_amount: 10, source: "t-canal" });
    const compteurs = trackersForRest([], f.resources);
    expect(rechargeTrackers(compteurs, { points: 37 }, "short")).toEqual({ points: 27 });
    expect(rechargeTrackers(compteurs, { points: 4 }, "short")).toEqual({ points: 0 });
    expect(rechargeTrackers(compteurs, { points: 37 }, "long")).toEqual({ points: 0 });
  });

  it("une partie à la source `regles`, ou qui n'a rien gardé, n'a aucune réserve", () => {
    expect(fiche({ canal: 10, magie: { magie: "regles" } }).resources).toEqual([]);
    expect(fiche({ canal: 10, magie: null }).resources).toEqual([]);
  });

  it("qui n'a jamais canalisé n'a pas de réserve, même en maniant un élément", () => {
    expect(fiche({ feu: 8 }).resources).toEqual([]);
  });

  it("un don ou une tare change les points par niveau, ou ferme le puits", () => {
    expect(reserve(fiche({ canal: 10, dons: don({ channeling_points: 1 }) }))?.max).toBe(70);
    expect(reserve(fiche({ canal: 10, dons: don({ channeling_points: -1 }) }))?.max).toBe(50);
    expect(fiche({ canal: 10, dons: don({ caps: [{ skill: "t-canal", level: 0 }] }) }).resources).toEqual([]);
  });

  it("une ressource du repos long sans retour au repos court n'y gagne rien", () => {
    expect(rechargeTrackers([{ id: "x", recharge: "long_rest" }], { x: 3 }, "short")).toEqual({ x: 3 });
  });

  it("un sort d'un point est gratuit quand toutes ses compétences ont atteint 5", () => {
    expect(pointsAPayer(1, [5, 7])).toBe(0);
    expect(pointsAPayer(1, [5, 4])).toBe(1);
    expect(pointsAPayer(2, [9, 9])).toBe(2);
  });
});
