import { describe, expect, it } from "vitest";
import { nombresDesValeurs, valeursAuRepos } from "./valeursAuRepos";

const des = (...v: number[]) => ({ nextInt: (max: number) => (v.shift() ?? 1) - 1 + 0 * max });
const RESSOURCES = [
  { key: "vision-1", max: 1, rest_value: { faces: 20 } },
  { key: "vision-2", max: 1, rest_value: { faces: 20 } },
  { key: "autre", max: 2 },
];

describe("V4-197 — des dés notés au Repos long (Présage)", () => {
  it("le repos tire un dé par ressource qui le demande et oublie les anciens", () => {
    expect(valeursAuRepos(RESSOURCES, { "valeur:vision-1": 3, "valeur:vieille": 9, autre: 1 }, des(17, 4))).toEqual({ autre: 1, "valeur:vision-1": 17, "valeur:vision-2": 4 });
  });

  it("les formules lisent le dé, et 0 une fois la ressource dépensée", () => {
    expect(nombresDesValeurs(RESSOURCES, { "valeur:vision-1": 17, "valeur:vision-2": 4, "vision-2": 1 })).toEqual({ "resource.vision-1.value": 17, "resource.vision-2.value": 0 });
  });
});
