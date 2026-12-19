import { describe, expect, it } from "vitest";
import { desSurLaCibleDuSort, type Modifier } from "./sheet";

/**
 * V4-195 — Malédiction, variante nécrotique : « 1d8 dégâts nécrotiques en plus
 * quand vous la blessez par un jet d'attaque ou un sort ». L'attaque lit déjà
 * le modificateur `damage` (sous condition `target_bears_effect`) ; un sort à
 * sauvegarde lance ses dés une fois pour toutes ses cibles, donc le dé de plus
 * se lit à part, cible par cible, sur la cible `damage.spell_target`.
 */
const malediction: Modifier = {
  target: "damage.spell_target",
  op: "add",
  value: 0,
  layer: 7,
  source: "effect:bestow-curse",
  label: "Malédiction",
  dice: [{ count: 1, faces: 8, label: "Malédiction", source: "effect:bestow-curse", damageType: "necrotic" }],
  if: { op: "target_bears_effect", key: "bestow-curse-necrotic" },
};
const hexe: Modifier = { ...malediction, target: "damage", if: { op: "target_bears_effect" as const, key: "hex-str" } };

describe("desSurLaCibleDuSort", () => {
  it("la cible maudite : 1d8 nécrotiques", () => {
    expect(desSurLaCibleDuSort({ situationalModifiers: [malediction] }, { situations: [], marques: ["bestow-curse-necrotic"] })).toEqual([
      expect.objectContaining({ count: 1, faces: 8, damageType: "necrotic" }),
    ]);
  });
  it("une autre cible : rien", () => {
    expect(desSurLaCibleDuSort({ situationalModifiers: [malediction] }, { situations: [], marques: [] })).toEqual([]);
  });
  it("Maléfice (« par un jet d'attaque ») ne s'ajoute pas à un sort à sauvegarde", () => {
    expect(desSurLaCibleDuSort({ situationalModifiers: [hexe] }, { situations: [], marques: ["hex-str"] })).toEqual([]);
  });
});
