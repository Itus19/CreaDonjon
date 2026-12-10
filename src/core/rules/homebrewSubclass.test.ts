import { describe, expect, it } from "vitest";
import { buildHomebrewSubclassEntry, subclassSlotWrite } from "./homebrewSubclass";
import { applyOverrides } from "./resolve";

describe("buildHomebrewSubclassEntry", () => {
  const base = {
    name: "  Arnaqueur arcanique ",
    parentClassKey: "rogue",
    description: "",
    pageRef: "",
    features: [{ name: "Incantation", level: 3, description: "Voir la table." }],
  };

  it("porte la classe parente, et cite ses aptitudes devenues des fiches (V4-57)", () => {
    const { subclass, features } = buildHomebrewSubclassEntry(base, "arnaqueur-arcanique");
    expect(subclass.name).toBe("Arnaqueur arcanique");
    expect(subclass.entry_type).toBe("subclass");
    expect(subclass.parent_class_key).toBe("rogue");
    expect(subclass.blocks).toEqual([{ block_type: "subclass_features", data: { features: [{ feature: "arnaqueur-arcanique-incantation", level: 3 }] } }]);
    expect(features).toEqual([
      {
        entry_key: "arnaqueur-arcanique-incantation",
        name: "Incantation",
        entry_type: "feature",
        parent_class_key: "rogue",
        blocks: [{ block_type: "description", data: { segments: [{ text: "Voir la table." }] } }],
      },
    ]);
  });

  it("n'ecrit aucun bloc description de sous-classe quand rien n'est rempli", () => {
    expect(buildHomebrewSubclassEntry(base, "x").subclass.blocks.some((b) => b.block_type === "description")).toBe(false);
  });

  it("omet page_ref quand il est vide, jamais en null", () => {
    const { subclass } = buildHomebrewSubclassEntry({ ...base, description: "Un roublard qui manie la magie." }, "x");
    const description = subclass.blocks.find((b) => b.block_type === "description");
    expect(description?.data).toEqual({ segments: [{ text: "Un roublard qui manie la magie." }] });
    expect(description?.data).not.toHaveProperty("page_ref");
  });

  it("ecrit une reference de page seule, sans texte", () => {
    const { subclass } = buildHomebrewSubclassEntry({ ...base, pageRef: " MdJ 2024, p. 131 " }, "x");
    const description = subclass.blocks.find((b) => b.block_type === "description");
    expect(description?.data).toEqual({ segments: [], page_ref: "MdJ 2024, p. 131" });
  });

  it("met la description avant les aptitudes", () => {
    const { subclass } = buildHomebrewSubclassEntry({ ...base, description: "Texte." }, "x");
    expect(subclass.blocks.map((b) => b.block_type)).toEqual(["description", "subclass_features"]);
  });

  it("ecarte une aptitude sans nom et trie par niveau ; une aptitude sans texte garde un bloc description vide", () => {
    const { subclass, features } = buildHomebrewSubclassEntry(
      {
        ...base,
        features: [
          { name: "Voleur de sorts", level: 17, description: "" },
          { name: "  ", level: 9, description: "oubliee" },
          { name: " Incantation ", level: 3, description: " Voir la table. " },
        ],
      },
      "aa"
    );
    expect(subclass.blocks.find((b) => b.block_type === "subclass_features")?.data).toEqual({
      features: [
        { feature: "aa-incantation", level: 3 },
        { feature: "aa-voleur-de-sorts", level: 17 },
      ],
    });
    expect(features.map((f) => [f.name, f.blocks])).toEqual([
      ["Incantation", [{ block_type: "description", data: { segments: [{ text: "Voir la table." }] } }]],
      ["Voleur de sorts", [{ block_type: "description", data: { segments: [] } }]],
    ]);
  });
});

describe("subclassSlotWrite", () => {
  const thief = { kind: "rule" as const, key: "thief" };

  it("sans surcharge a ce niveau : un patch qui porte TOUT le tableau", () => {
    const write = subclassSlotWrite(null, [thief], "arcane-trickster");
    expect(write).toEqual({ action: "patch_block", payload: null, patch: { options: [thief, { kind: "rule", key: "arcane-trickster" }] } });
  });

  it("une classe sans option connue recoit un tableau d'une seule option", () => {
    expect(subclassSlotWrite(null, undefined, "arcane-trickster").patch).toEqual({ options: [{ kind: "rule", key: "arcane-trickster" }] });
  });

  it("n'ajoute pas deux fois la meme option", () => {
    expect(subclassSlotWrite(null, [thief], "thief").patch).toEqual({ options: [thief] });
  });

  it("garde les autres champs d'un patch deja pose a ce niveau (l'upsert le remplace)", () => {
    const existing = { action: "patch_block" as const, payload: null, patch: { label: "Archétype", options: [thief] } };
    expect(subclassSlotWrite(existing, [thief], "arcane-trickster").patch).toEqual({
      label: "Archétype",
      options: [thief, { kind: "rule", key: "arcane-trickster" }],
    });
  });

  it("reecrit un bloc ajoute a ce niveau plutot que de le transformer en patch", () => {
    const payload = { block_type: "subclass_slot", display: {}, data: { label: "Voie", chosen_at_level: 3, options: [thief] }, display_order: 300 };
    const write = subclassSlotWrite({ action: "add_block", payload, patch: null }, [thief], "arcane-trickster");
    expect(write.action).toBe("add_block");
    expect(write.patch).toBeNull();
    expect(write.payload).toEqual({ ...payload, data: { ...payload.data, options: [thief, { kind: "rule", key: "arcane-trickster" }] } });
  });

  it("appliquee par le vrai resolveur, la nouvelle option s'ajoute a celles de la base", () => {
    const base = {
      entry_key: "rogue",
      entry_type: "class",
      blocks: [{ block_type: "subclass_slot", display: {}, data: { label: "Archétype", chosen_at_level: 3, options: [thief] }, display_order: 1 }],
    };
    const write = subclassSlotWrite(null, [thief], "arcane-trickster");
    const resolved = applyOverrides(base, [{ block_type: "subclass_slot", action: write.action, payload: write.payload, patch: write.patch }]);
    expect(resolved?.blocks[0].data).toEqual({ label: "Archétype", chosen_at_level: 3, options: [thief, { kind: "rule", key: "arcane-trickster" }] });
  });
});

describe("V3.1-203 — les sorts accordés d'une aptitude", () => {
  const seduction = {
    name: "Collège de la séduction",
    parentClassKey: "bard",
    description: "",
    pageRef: "Manuel des joueurs 2024, p. 66",
    features: [
      {
        name: "Magie envoûtante",
        level: 3,
        description: "",
        spells: [
          { key: "charm-person", alwaysPrepared: true },
          { key: "mirror-image", alwaysPrepared: true },
        ],
      },
      { name: "Mante de majesté", level: 6, description: "", spells: [{ key: "command", alwaysPrepared: true, freeCast: { uses: 1, refresh: "long_rest" as const } }] },
      { name: "Majesté souveraine", level: 14, description: "" },
    ],
  };

  it("chaque sort va dans la fiche de l'aptitude (bloc granted_spells), toujours préparé, avec son lancer sans emplacement", () => {
    const { features } = buildHomebrewSubclassEntry(seduction, "college-de-la-seduction");
    const sorts = (i: number) => features[i].blocks.find((b) => b.block_type === "granted_spells")?.data;
    expect(sorts(0)).toEqual({ spells: [{ key: "charm-person", always_prepared: true }, { key: "mirror-image", always_prepared: true }] });
    expect(sorts(1)).toEqual({ spells: [{ key: "command", always_prepared: true, free_cast: { uses: 1, refresh: "long_rest" } }] });
    expect(sorts(2)).toBeUndefined();
  });

  it("un sort sans clé, ou ni préparé ni gratuit, est écarté", () => {
    const { features } = buildHomebrewSubclassEntry(
      {
        ...seduction,
        features: [
          { name: "Majesté souveraine", level: 14, description: "", spells: [{ key: " ", alwaysPrepared: true }] },
          { name: "A", level: 3, description: "", spells: [{ key: "command", alwaysPrepared: false }] },
        ],
      },
      "c"
    );
    expect(features.every((f) => !f.blocks.some((b) => b.block_type === "granted_spells"))).toBe(true);
  });
});
