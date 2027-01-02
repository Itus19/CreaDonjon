import { describe, expect, it } from "vitest";
import { clesCitees } from "@/src/core/rules/clesCitees";
import { texteDuGabarit, vueSansClasse } from "./fichesSansClasseFr";

const lignes = (type: string, data: unknown, titre: string) => vueSansClasse(type, data)?.tableaux.find((t) => t.titre === titre)?.lignes;

describe("les fiches des règles sans classes (V5-49)", () => {
  it("dit d'une compétence ce qu'elle nourrit, ce qu'elle couvre, et ses techniques dans l'ordre des niveaux", () => {
    const data = { family: "martial", trains: "power", weapons: ["longsword"], checks: ["athletics"], book_max: 0, techniques: [{ feature: "apt-b", tiers: [{ level: 8, class_level: 2 }] }, { feature: "apt-a", tiers: [{ level: 3, class_level: 1 }, { level: 11, class_level: 5 }] }] };
    const vue = vueSansClasse("skill", data);
    expect(vue?.puces).toContain("Nourrit Puissance");
    expect(vue?.puces).toContain("Ne s'apprend pas dans un livre");
    expect(lignes("skill", data, "Ce qu'elle couvre")).toEqual([["Tests", "Athlétisme"], ["Armes", { cles: ["longsword"] }]]);
    const techniques = lignes("skill", data, "Ses techniques");
    expect(techniques?.map((l) => [l[0], l[2], l[3]])).toEqual([["3", { cles: ["apt-a"] }, "11"], ["8", { cles: ["apt-b"] }, "—"]]);
    expect(clesCitees([{ blockType: "skill", data }])).toEqual(["longsword", "apt-b", "apt-a"]);
  });

  it("range les prières par domaine, celles de toute foi d'abord", () => {
    const data = { family: "link", magic: { kind: "faith", common: ["bless"], domains: { sun: ["light"] } } };
    expect(lignes("skill", data, "Les prières")).toEqual([["Toute foi", { cles: ["bless"] }], ["Le soleil", { cles: ["light"] }]]);
    expect(clesCitees([{ blockType: "skill", data }])).toEqual(["bless", "light"]);
  });

  it("dit d'un don ce qu'il change, face à l'ordinaire, et d'une tare ce qu'elle rend", () => {
    const don = { kind: "gift", category: "body", cost: 2, sources: { book: { rate: 2 } }, day_hours: 10, excludes: ["tare-x"] };
    expect(vueSansClasse("gift", don)?.puces).toContain("Coûte 2 points");
    expect(lignes("gift", don, "Ce qui change")).toEqual([["Une heure dans un livre", "compte ×2, au lieu de ×1,5"], ["Une journée de pratique", "compte 10 heures, au lieu de 8"]]);
    expect(vueSansClasse("gift", { kind: "flaw", category: "body", cost: 1, faith: "forsaken" })?.puces).toContain("Rend 1 point");
    expect(clesCitees([{ blockType: "gift", data: don }])).toEqual(["tare-x"]);
  });

  it("lit le dé nommé d'un gabarit plutôt que son nom technique", () => {
    const data = {
      kind: "template", epithet: { m: "enflammé", f: "enflammée" }, weight: 1, challenge_steps: 1,
      values: { brulure: { op: "dice", count: { op: "ref", name: "tier" }, faces: 6 } }, extra_damage: [{ dice: { op: "ref", name: "brulure" }, type: "fire" }], armor_class: -1,
    };
    const dit = lignes("creature_template", data, "Ce qui change");
    expect(dit).toContainEqual(["Classe d'armure", "−1"]);
    expect(dit).toContainEqual(["À chaque touche, en plus", "1d6 à 4d6, selon sa puissance (feu)"]);
    expect(texteDuGabarit([{ description: "Inflige {brulure} dégâts ; {autre} reste." }], data)).toEqual([{ description: "Inflige 1d6 à 4d6 dégâts ; {autre} reste." }]);
  });

  it("ne dit rien d'un autre bloc ni d'une donnée illisible", () => {
    expect(vueSansClasse("armor", {})).toBeNull();
    expect(vueSansClasse("skill", { family: "martial", book_max: -1 })).toBeNull();
    expect(clesCitees([{ blockType: "skill", data: null }, { blockType: "spell_casting", data: {} }])).toEqual([]);
  });
});
