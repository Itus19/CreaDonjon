import { describe, expect, it } from "vitest";
import {
  aptitudesDeLaClasse,
  avecAptitudes,
  avecCellule,
  avecColonne,
  avecNiveauMax,
  bonusDeMaitrise,
  celluleEcrite,
  celluleLue,
  cleDeColonneDeClasse,
  colonneRenommee,
  niveauxLus,
  progressionNeuve,
  sansColonne,
} from "./classeEditeur";
import type { ClassProgressionBlockData } from "@/src/core/schemas/rule-blocks";

describe("la table de progression d'une classe (V4-63, PR 7)", () => {
  it("une classe neuve a vingt niveaux et le bonus de maîtrise du livre", () => {
    const p = progressionNeuve();
    expect(p.rows).toHaveLength(20);
    expect(p.rows.map((r) => r.prof_bonus)).toEqual([2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6]);
    expect(bonusDeMaitrise(17)).toBe(6);
  });

  const table: ClassProgressionBlockData = {
    max_level: 3,
    columns: [],
    rows: [
      { level: 1, prof_bonus: 2, features: [{ feature: "rage" }, { feature: "unarmored-defense" }] },
      { level: 2, prof_bonus: 2, features: [{ feature: "reckless-attack" }, { choice: "libre" }] },
      { level: 3, prof_bonus: 2, features: [{ feature: "asi" }, { feature: "rage" }] },
    ],
  };

  it("se lit comme une liste d'aptitudes, chacune avec tous ses niveaux", () => {
    expect(aptitudesDeLaClasse(table)).toEqual([
      { feature: "rage", niveaux: [1, 3] },
      { feature: "unarmored-defense", niveaux: [1] },
      { feature: "reckless-attack", niveaux: [2] },
      { feature: "asi", niveaux: [3] },
    ]);
  });

  it("se réécrit d'après la liste sans rien changer quand la liste est la même", () => {
    expect(avecAptitudes(table, aptitudesDeLaClasse(table))).toEqual(table);
  });

  it("garde l'ordre d'avant dans chaque niveau, ajoute les nouvelles à la fin, retire celles qu'on enlève", () => {
    const liste = aptitudesDeLaClasse(table).filter((a) => a.feature !== "unarmored-defense");
    liste[0] = { feature: "rage", niveaux: [1, 2, 3] };
    liste.push({ feature: "nouvelle:1", niveaux: [1] });
    const r = avecAptitudes(table, liste);
    expect(r.rows.map((x) => x.features)).toEqual([
      [{ feature: "rage" }, { feature: "nouvelle:1" }],
      [{ feature: "reckless-attack" }, { choice: "libre" }, { feature: "rage" }],
      [{ feature: "asi" }, { feature: "rage" }],
    ]);
  });

  it("lit des niveaux écrits à la main", () => {
    expect(niveauxLus("4, 8 12;4", 20)).toEqual([4, 8, 12]);
    expect(niveauxLus("0", 20)).toBeNull();
    expect(niveauxLus("21", 20)).toBeNull();
    expect(niveauxLus("", 20)).toBeNull();
  });

  it("change de niveau maximum", () => {
    expect(avecNiveauMax(table, 2).rows).toHaveLength(2);
    expect(avecNiveauMax(table, 5).rows.at(-1)).toEqual({ level: 5, prof_bonus: 3, features: [] });
  });

  it("ajoute, renomme et retire une colonne de valeurs avec ses valeurs", () => {
    const cle = cleDeColonneDeClasse("Points de focus", new Set());
    expect(cle).toBe("class_specific_points_de_focus");
    let t = avecColonne(table, { key: cle, label: { fr: "Points de focus" }, kind: "value" });
    t = avecCellule(t, 2, cle, celluleLue("2"));
    expect(t.rows[1]![cle]).toBe(2);
    t = colonneRenommee(t, cle, "Focus", "class_specific_focus");
    expect(t.rows[1]!.class_specific_focus).toBe(2);
    expect(t.columns.at(-1)!.label.fr).toBe("Focus");
    t = sansColonne(t, "class_specific_focus");
    expect(t.columns).toEqual([]);
    expect("class_specific_focus" in t.rows[1]!).toBe(false);
    expect(sansColonne(t, "prof_bonus")).toBe(t);
  });

  it("lit et écrit les cellules : nombre, dé de l'Attaque sournoise, texte, vide", () => {
    expect(celluleLue(" 3 ")).toBe(3);
    expect(celluleLue("3d6")).toEqual({ dice_count: 3, dice_value: 6 });
    expect(celluleEcrite({ dice_count: 3, dice_value: 6 })).toBe("3d6");
    expect(celluleLue("+2 m")).toBe("+2 m");
    expect(celluleLue("")).toBeUndefined();
    expect(celluleEcrite(undefined)).toBe("");
  });
});
