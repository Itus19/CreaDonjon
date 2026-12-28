import { describe, expect, it } from "vitest";
import { creaturesAutour, type CreatureDuCombat } from "./creaturesAutour";

describe("creaturesAutour", () => {
  const c = (id: string, x: number | null, camp: "ally" | "enemy" = "enemy", abattu = false): CreatureDuCombat => ({ id, label: id, camp, pos: x === null ? null : { x, y: 0 }, abattu });
  it("garde les adversaires à portée, selon le plan", () => {
    const liste = [c("cible", 0), c("proche", 1.5), c("loin", 3), c("ami", 1, "ally"), c("mort", 1, "enemy", true)];
    expect(creaturesAutour(liste, "cible", 1.51).map((x) => x.id)).toEqual(["proche"]);
    expect(creaturesAutour(liste, "cible", 9.01).map((x) => x.id)).toEqual(["proche", "loin"]);
  });
  it("sans plan : toutes les autres créatures adverses", () => {
    const liste = [c("cible", null), c("a", null), c("b", null), c("ami", null, "ally")];
    expect(creaturesAutour(liste, "cible", 1.51).map((x) => x.id)).toEqual(["a", "b"]);
  });
  it("avec un plan, une créature non posée est écartée", () => {
    expect(creaturesAutour([c("cible", 0), c("pasPosee", null)], "cible", 9.01)).toEqual([]);
  });
});
