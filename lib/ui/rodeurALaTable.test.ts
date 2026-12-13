import { describe, expect, it } from "vitest";
import { choixDuRodeur, creaturesAutour, RAYON_BRISEUR_M, RAYON_PROIE_M, type CreatureDuCombat } from "./rodeurALaTable";

const chasseur = (level: number) => [{ class: { kind: "rule", key: "ranger" }, level, subclass: { kind: "rule", key: "hunter" } }];

describe("choixDuRodeur", () => {
  it("rien sans la sous-classe Chasseur", () => {
    const classes = [{ class: { kind: "rule", key: "ranger" }, level: 11, subclass: { kind: "rule", key: "beast-master" } }];
    expect(choixDuRodeur({ classes, choices: { "hunter-hunters-prey.option": ["horde-breaker"] } })).toEqual({ briseur: false, proieSuperieure: false, savoir: false });
  });
  it("Savoir et Briseur de hordes au niveau 3, Proie supérieure au 11", () => {
    const choices = { "ranger.hunter.hunter-hunters-prey.option": ["horde-breaker"] };
    expect(choixDuRodeur({ classes: chasseur(2), choices })).toEqual({ briseur: false, proieSuperieure: false, savoir: false });
    expect(choixDuRodeur({ classes: chasseur(3), choices })).toEqual({ briseur: true, proieSuperieure: false, savoir: true });
    expect(choixDuRodeur({ classes: chasseur(11), choices }).proieSuperieure).toBe(true);
  });
  it("Pourfendeur de colosses : pas de Briseur de hordes", () => {
    expect(choixDuRodeur({ classes: chasseur(5), choices: { "hunter-hunters-prey.option": ["colossus-slayer"] } }).briseur).toBe(false);
  });
});

describe("creaturesAutour", () => {
  const c = (id: string, x: number | null, camp: "ally" | "enemy" = "enemy", abattu = false): CreatureDuCombat => ({ id, label: id, camp, pos: x === null ? null : { x, y: 0 }, abattu });
  it("garde les adversaires à portée, selon le plan", () => {
    const liste = [c("cible", 0), c("proche", 1.5), c("loin", 3), c("ami", 1, "ally"), c("mort", 1, "enemy", true)];
    expect(creaturesAutour(liste, "cible", RAYON_BRISEUR_M).map((x) => x.id)).toEqual(["proche"]);
    expect(creaturesAutour(liste, "cible", RAYON_PROIE_M).map((x) => x.id)).toEqual(["proche", "loin"]);
  });
  it("sans plan : toutes les autres créatures adverses", () => {
    const liste = [c("cible", null), c("a", null), c("b", null), c("ami", null, "ally")];
    expect(creaturesAutour(liste, "cible", RAYON_BRISEUR_M).map((x) => x.id)).toEqual(["a", "b"]);
  });
  it("avec un plan, une créature non posée est écartée", () => {
    expect(creaturesAutour([c("cible", 0), c("pasPosee", null)], "cible", RAYON_PROIE_M)).toEqual([]);
  });
});
