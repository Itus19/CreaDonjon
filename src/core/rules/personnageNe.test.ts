import { describe, expect, it } from "vitest";
import { zCharacterBlockData } from "../schemas/blocks/character";
import { zInventoryBlockData } from "../schemas/blocks/inventory";
import { totalValueCp } from "./currency";
import { refusDesDons } from "./dons";
import { JEU_D_ESSAI } from "./naissanceEssai";
import type { JeuDeNaissance } from "./naitre";
import { affairesDeNaissance, blocDeNaissance, competencesEnVue, tirerNaissance, type EspeceANaitre } from "./personnageNe";

const JEU: JeuDeNaissance = {
  ...JEU_D_ESSAI,
  competences: [...JEU_D_ESSAI.competences, { key: "t-lame", name: "Lame", family: "armes", weapons: ["dagger"] }, { key: "t-cuir", name: "Cuir porté", family: "corps", roles: ["armor"] }],
};
const ESPECES: EspeceANaitre[] = [
  { key: "human", label: "Humain", adulte: 18, gifts: [] },
  { key: "elf", label: "Elfe", adulte: 100, gifts: ["d-main", "absent"] },
];
const tires = JEU.origines.flatMap((o) => Array.from({ length: 40 }, (_, i) => tirerNaissance(JEU, ESPECES, 7, o.key, i)!));

describe("un personnage tiré dans des règles sans classes (V5-52)", () => {
  it("chaque origine en donne un, toujours le même pour la même graine", () => {
    expect(tires.every((p) => p !== null)).toBe(true);
    expect(tirerNaissance(JEU, ESPECES, 7, "o-four", 3)).toEqual(tirerNaissance(JEU, ESPECES, 7, "o-four", 3));
    expect(tirerNaissance(JEU, ESPECES, 7, "o-four", 3)).not.toEqual(tirerNaissance(JEU, ESPECES, 7, "o-four", 4));
    expect(tirerNaissance(JEU, ESPECES, 7, "inconnue", 0)).toBeNull();
  });
  it("sa fiche n'a pas de classe, sait se battre, et ses affaires sont valides", () => {
    for (const p of tires) {
      const bloc = zCharacterBlockData.parse(blocDeNaissance(p));
      expect(bloc.classes).toEqual([]);
      expect(p.ne.practice.hours["t-lame"]).toBeGreaterThan(0);
      const sac = zInventoryBlockData.parse(affairesDeNaissance(JEU, p));
      expect(sac.items).toContainEqual(expect.objectContaining({ ref: { kind: "rule", key: "dagger" } }));
      expect(competencesEnVue(JEU, p, 3).map((c) => c.level)).toEqual([...competencesEnVue(JEU, p, 3).map((c) => c.level)].sort((a, b) => b - a));
    }
  });
  it("ses dons tiennent dans le budget, et ceux de l'espèce sont en plus", () => {
    for (const p of tires) {
      const recus = p.especeKey === "elf" ? [{ key: "d-main" }] : [];
      const achetes = p.ne.gifts.filter((g) => !recus.some((r) => r.key === g.key) && !JEU.dons.find((d) => d.key === g.key)?.drawn);
      expect(refusDesDons(JEU.dons, JEU.competences, { choisis: achetes, recus })).toEqual([]);
      if (p.especeKey === "elf") expect(p.ne.gifts).toContainEqual({ key: "d-main" });
    }
    expect(tires.some((p) => p.ne.gifts.length > 1)).toBe(true);
  });
  it("la rue n'élève pas et ne donne aucun bien ; un foyer modeste laisse une bourse", () => {
    const [rue, forge] = ["o-rue", "o-forge"].map((o) => tires.filter((p) => p.origine === o));
    expect(rue!.every((p) => p.home === "none" && p.ne.goods.length === 0)).toBe(true);
    expect(forge!.every((p) => totalValueCp(affairesDeNaissance(JEU, p).currency) > 0)).toBe(true);
    expect(new Set(forge!.map((p) => p.home)).size).toBeGreaterThan(2);
  });
});
