import { describe, expect, it } from "vitest";
import { SeededRng } from "../dice/rng";
import { resolveChoices, type ChoiceSource, type FeatChoiceData } from "./choices";
import type { ChoiceGrant } from "../schemas/rule-blocks/choices";
import { zSpellcastingBlockData } from "../schemas/blocks/spellcasting";
import { budgetDeSortsDeClasse } from "./budgetSorts";
import { remplirChoixOuverts, remplirChoixRestants, tirerSansRemise, tirerSortsDeClasse } from "./remplirChoix";

const SPELLS = {
  guidance: { level: 0, lists: ["cleric", "druid"] },
  "sacred-flame": { level: 0, lists: ["cleric"] },
  thaumaturgy: { level: 0, lists: ["cleric"] },
  bless: { level: 1, lists: ["cleric", "paladin"] },
  "cure-wounds": { level: 1, lists: ["cleric", "druid"] },
  "shield-of-faith": { level: 1, lists: ["cleric"] },
  "spiritual-weapon": { level: 2, lists: ["cleric"] },
  "magic-missile": { level: 1, lists: ["sorcerer", "wizard"] },
  "fire-bolt": { level: 0, lists: ["sorcerer", "wizard"] },
  light: { level: 0, lists: ["cleric", "wizard"] },
};

const MAGIC_INITIATE_GRANTS: ChoiceGrant[] = [
  {
    id: "list",
    label: { fr: "Liste de sorts" },
    from: {
      kind: "option",
      options: (["cleric", "wizard"] as const).map((list) => ({
        id: list,
        label: { fr: list },
        grants: [
          { id: "cantrips", label: { fr: "Sorts mineurs" }, count: 2, from: { kind: "spell", list, level: 0 } },
          { id: "spell", label: { fr: "Sort de niveau 1" }, from: { kind: "spell", list, level: 1 } },
        ],
      })),
    },
  },
  { id: "ability", label: { fr: "Caractéristique d'incantation" }, from: { kind: "ability", options: ["int", "wis", "cha"], spellcasting: true } },
];
const MAGIC_INITIATE: FeatChoiceData = { key: "magic-initiate", label: "Initié à la magie", category: "origin", modifiers: [], grants: MAGIC_INITIATE_GRANTS };

describe("tirerSansRemise", () => {
  it("tire des éléments distincts, au plus la taille de la liste", () => {
    const tires = tirerSansRemise(new SeededRng(1), ["a", "b", "c"], 5);
    expect(new Set(tires).size).toBe(3);
  });
});

describe("remplirChoixRestants", () => {
  it("évite une compétence déjà maîtrisée tant qu'il reste d'autres options", () => {
    const choices = remplirChoixRestants(
      new SeededRng(3),
      [{ id: "fighter.skills", count: 2, options: ["athletics", "intimidation", "perception"], kind: "skill" }],
      {},
      ["athletics", "intimidation"]
    );
    expect(choices["fighter.skills"]).toEqual(expect.arrayContaining(["perception"]));
    expect((choices["fighter.skills"] as string[]).length).toBe(2);
  });

  it("ne touche pas un choix déjà répondu", () => {
    const choices = remplirChoixRestants(new SeededRng(3), [{ id: "x", count: 1, options: ["a", "b"], kind: "language" }], { x: ["b"] }, []);
    expect(choices.x).toEqual(["b"]);
  });
});

describe("remplirChoixOuverts", () => {
  it("choisit une liste, puis les sorts que cette liste ouvre, sans laisser de choix ouvert", () => {
    const source: ChoiceSource = { key: "magic-initiate", label: "Initié à la magie", layer: 5, grants: MAGIC_INITIATE_GRANTS };
    const input = { sources: [source], choices: {}, characterLevel: 1 };
    const choices = remplirChoixOuverts(new SeededRng(11), input, { spells: SPELLS });
    const r = resolveChoices({ ...input, choices, spells: SPELLS });
    expect(r.open.every((o) => o.chosen.length === o.count)).toBe(true);
    const liste = (choices["magic-initiate.list"] as string[])[0]!;
    const mineurs = choices[`magic-initiate.list.${liste}.cantrips`] as string[] | undefined;
    expect(mineurs?.length).toBe(2);
  });

  it("garde une réponse imposée par une autre fiche", () => {
    const source: ChoiceSource = { key: "magic-initiate", label: "Initié à la magie", layer: 5, grants: MAGIC_INITIATE_GRANTS };
    const input = { sources: [source], choices: {}, characterLevel: 1, presets: { "magic-initiate.list": ["cleric"] } };
    const choices = remplirChoixOuverts(new SeededRng(5), input, { spells: SPELLS });
    expect(choices["magic-initiate.list"]).toBeUndefined();
    expect((choices["magic-initiate.list.cleric.cantrips"] as string[]).length).toBe(2);
  });

  it("choisit un don de la bonne catégorie, puis ses propres choix", () => {
    const source: ChoiceSource = {
      key: "human",
      label: "Humain",
      layer: 2,
      grants: [{ id: "versatile", label: { fr: "Polyvalent" }, from: { kind: "feat", category: "origin" } }],
    };
    const archery: FeatChoiceData = { key: "archery", label: "Archerie", category: "fighting-style", modifiers: [], grants: [] };
    const input = { sources: [source], choices: {}, characterLevel: 1, feats: { "magic-initiate": MAGIC_INITIATE, archery } };
    const choices = remplirChoixOuverts(new SeededRng(2), input, { spells: SPELLS });
    expect(choices["human.versatile"]).toEqual(["magic-initiate"]);
    expect(choices["human.versatile.magic-initiate.ability"]).toBeDefined();
  });
});

describe("sorts de classe", () => {
  const blocs = [
    { blockType: "spellcasting_progression", data: { ability: "wis", starts_at_level: 1, info: [] } },
    { blockType: "class_progression", data: { rows: [{ level: 1, spellcasting_cantrips_known: 2, spellcasting_spell_slots_level_1: 2 }] } },
  ];

  it("lit le budget comme l'assistant : modificateur + niveau pour un lanceur qui prépare", () => {
    const b = budgetDeSortsDeClasse("cleric", "Clerc", 1, { str: 10, dex: 10, con: 10, int: 10, wis: 15, cha: 10 }, blocs)!;
    expect(b).toMatchObject({ cantripsAllowed: 2, spellsAllowed: 3, maxSpellLevel: 1, ability: "wis" });
  });

  it("tire des sorts de la liste, du bon niveau, dans le budget", () => {
    const b = budgetDeSortsDeClasse("cleric", "Clerc", 1, { str: 10, dex: 10, con: 10, int: 10, wis: 15, cha: 10 }, blocs)!;
    const bloc = zSpellcastingBlockData.parse(tirerSortsDeClasse(new SeededRng(4), [b], SPELLS));
    const cles = bloc.known.map((k) => (k.ref.kind === "rule" ? k.ref.key : ""));
    expect(cles.filter((k) => SPELLS[k as keyof typeof SPELLS].level === 0)).toHaveLength(2);
    expect(cles.filter((k) => SPELLS[k as keyof typeof SPELLS].level === 1)).toHaveLength(3);
    expect(cles).not.toContain("spiritual-weapon");
    expect(cles).not.toContain("magic-missile");
    expect(bloc.sources).toEqual([{ class: "cleric", ability: "wis" }]);
  });

  it("ne reprend pas un sort qu'une autre source donne déjà, et rend undefined sans budget", () => {
    const b = budgetDeSortsDeClasse("cleric", "Clerc", 1, { str: 10, dex: 10, con: 10, int: 10, wis: 15, cha: 10 }, blocs)!;
    const bloc = tirerSortsDeClasse(new SeededRng(4), [b], SPELLS, new Set(["guidance"]))!;
    expect(bloc.known.map((k) => (k.ref.kind === "rule" ? k.ref.key : ""))).not.toContain("guidance");
    expect(tirerSortsDeClasse(new SeededRng(4), [], SPELLS)).toBeUndefined();
  });

  it("V3.2-219 : un magicien remplit un grimoire de 6 sorts et en prépare son budget", () => {
    const sorts = Object.fromEntries(
      ["a", "b", "c", "d", "e", "f", "g", "h"].map((k) => [`w-${k}`, { level: 1, lists: ["wizard"] }]).concat([["fire-bolt", { level: 0, lists: ["wizard"] }]])
    );
    const b = { classKey: "wizard", className: "Magicien", spellList: "wizard", ability: "int", cantripsAllowed: 1, spellsAllowed: 4, maxSpellLevel: 1 };
    const bloc = zSpellcastingBlockData.parse(tirerSortsDeClasse(new SeededRng(4), [b], sorts));
    expect(bloc.known.filter((k) => k.origin === "spellbook")).toHaveLength(6);
    expect(bloc.known.find((k) => k.ref.kind === "rule" && k.ref.key === "fire-bolt")?.origin).toBe("class");
    expect(bloc.prepared).toHaveLength(5);
    expect(bloc.prepared).toContain("fire-bolt");
  });
});
