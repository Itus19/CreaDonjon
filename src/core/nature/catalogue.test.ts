import { describe, expect, it } from "vitest";
import srd from "@/data/srd/srd-2024.json";
import { BIOMES, type Biome } from "../worldgen/biomes";
import { ABUNDANCE, ANIMALS, PLANTS, type Period } from "./catalogue";

const wildIn = (biome: Biome) => PLANTS.flatMap((p) => (p.wild?.biomes.includes(biome) ? [p.wild] : []));
const srdKeys = new Set(srd.Monsters.map((m) => m.index));
const animalKeys = new Set(ANIMALS.map((a) => a.key));

describe("le catalogue de la nature (V4-74)", () => {
  it("garde les effectifs des listes relues", () => {
    // 200 à la relecture, puis trois champignons là où une réserve n'avait aucune espèce (V4-76), puis les substances de V4-217.
    expect(PLANTS.filter((p) => p.wild)).toHaveLength(209);
    expect(PLANTS.filter((p) => p.cultivated)).toHaveLength(45);
  });

  it("n'a aucune clé en double", () => {
    for (const list of [PLANTS, ANIMALS]) {
      const keys = list.map((e) => e.key);
      expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([]);
    }
  });

  it.each(BIOMES)("%s a des plantes, des bêtes et une abondance", (biome) => {
    expect(wildIn(biome).length).toBeGreaterThan(0);
    expect(ANIMALS.filter((a) => a.biomes.includes(biome)).length).toBeGreaterThan(0);
    expect(ABUNDANCE.base[biome]).toBeDefined();
  });

  // Le glacier est presque nu, c'est voulu (flore.md).
  it.each(BIOMES.filter((b) => b !== "glacier"))("%s a de quoi manger, se soigner et s'empoisonner à chaque période où il pousse quelque chose", (biome) => {
    const plants = wildIn(biome);
    const named = new Set<Period>(plants.flatMap((p) => p.periods).filter((p) => p !== "all_year"));
    const missing = [...named].flatMap((period) =>
      (["edible", "medicinal", "toxic"] as const)
        .filter((use) => !plants.some((p) => p.uses.includes(use) && (p.periods.includes(period) || p.periods.includes("all_year"))))
        .map((use) => `${use} : ${period}`),
    );
    expect(missing).toEqual([]);
  });

  it("ne confond une plante qu'avec une plante du catalogue", () => {
    const keys = new Set(PLANTS.map((p) => p.key));
    const unknown = PLANTS.filter((p) => p.wild?.lookalike && !keys.has(p.wild.lookalike));
    expect(unknown.map((p) => p.key)).toEqual([]);
  });

  it("ne cite que des fiches qui existent dans le SRD", () => {
    const cited = ANIMALS.flatMap((a) => [a.srd, a.modelSrd].filter((k): k is string => k !== undefined));
    expect(cited.filter((k) => !srdKeys.has(k))).toEqual([]);
  });

  it("donne un habitat à toutes les bêtes du SRD", () => {
    const missing = srd.Monsters.filter((m) => m.type.includes("Beast") && !animalKeys.has(m.index));
    expect(srd.Monsters.filter((m) => m.type.includes("Beast")).length).toBeGreaterThan(80);
    expect(missing.map((m) => m.index)).toEqual([]);
  });

  it("ne perd aucune créature de la table des rencontres de la route", () => {
    // La table d'avant V4-78 (`FAUNE`, une liste par terrain), clé par clé.
    const road = ["ankheg", "basilisk", "black-bear", "boar", "brown-bear", "bugbear-warrior", "constrictor-snake", "crocodile", "dire-wolf", "ghoul", "giant-badger", "giant-frog", "giant-goat", "giant-hyena", "giant-poisonous-snake", "giant-scorpion", "giant-spider", "giant-vulture", "gnoll", "goblin-warrior", "griffon", "harpy", "hobgoblin-warrior", "hyena", "ice-mephit", "jackal", "lion", "manticore", "ogre", "owlbear", "panther", "polar-bear", "stirge", "swarm-of-insects", "will-o-wisp", "winter-wolf", "wolf", "worg", "zombie"];
    expect(road.filter((k) => !animalKeys.has(k))).toEqual([]);
  });

  it("donne une fiche modèle au gros gibier qui n'en a pas", () => {
    const bare = ANIMALS.filter((a) => a.role === "big_game" && !a.srd && !a.modelSrd);
    expect(bare.map((a) => a.key)).toEqual([]);
  });

  it("V4-78 : les PX d'une bête sont ceux de sa fiche du SRD", () => {
    const px = new Map((srd as unknown as { Monsters: { index: string; xp: number }[] }).Monsters.map((m) => [m.index, m.xp]));
    for (const a of ANIMALS) {
      const cle = a.srd ?? a.modelSrd;
      if (cle && ["predator", "big_game", "monster"].includes(a.role)) expect(a.xp, a.key).toBe(px.get(cle));
    }
  });
});
