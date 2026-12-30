import { describe, expect, it } from "vitest";
import { coverageOf } from "./coverage";
import { assembleCoverage, classesOfEntry, formatCoverageReport, levelOfEntry, type ReportEntry } from "./coverageReport";

const fiche = (p: Partial<ReportEntry> & { key: string; type: string }): ReportEntry => ({
  id: p.key,
  name: p.key,
  sourceRaw: {},
  blocks: [],
  ...p,
});

describe("assembleCoverage : fiches de lignage (V4-58)", () => {
  const rows = assembleCoverage([
    fiche({ key: "sens", type: "feature", blocks: [{ block_type: "choices", data: {} }] }),
    fiche({ key: "lignage-feerique", type: "feature" }),
    fiche({ key: "lineage-spell-lumiere", type: "feature" }),
    fiche({ key: "vision-36", type: "feature", blocks: [{ block_type: "modifiers", data: {} }] }),
    fiche({
      key: "fee",
      type: "species",
      blocks: [{ block_type: "species_traits", data: { traits: [{ kind: "rule", key: "sens" }, { kind: "rule", key: "lignage-feerique" }] } }],
    }),
    fiche({
      key: "lignage-feerique-sombre",
      type: "species",
      sourceRaw: { species: { index: "fee" } },
      blocks: [
        { block_type: "species_traits", data: { lineage_of: { kind: "rule", key: "fee" }, traits: [{ kind: "rule", key: "vision-36" }, { kind: "rule", key: "lineage-spell-lumiere" }] } },
        { block_type: "granted_spells", data: { spells: [{ key: "lumiere" }] } },
      ],
    }),
  ]);
  const de = (k: string) => rows.find((r) => r.key === k)!;

  it("le trait qui annonce les lignages et celui qui nomme un sort accordé comptent comme joués", () => {
    expect(de("fee").result.state).toBe("playable");
    expect(de("lignage-feerique-sombre").result.state).toBe("playable");
  });
});

describe("levelOfEntry", () => {
  it("lit un niveau numérique, un sort ou une aptitude", () => {
    expect(levelOfEntry({ level: 3 }, [])).toBe(3);
  });
  it("lit « classe-N » dans level.index", () => {
    expect(levelOfEntry({ level: { index: "rogue-11" } }, [])).toBe(11);
  });
  it("se rabat sur le bloc spell_casting", () => {
    expect(levelOfEntry({}, [{ block_type: "spell_casting", data: { level: 2 } }])).toBe(2);
  });
  it("rend undefined sans niveau", () => {
    expect(levelOfEntry({}, [])).toBeUndefined();
  });
});

describe("assembleCoverage", () => {
  const entries: ReportEntry[] = [
    fiche({ key: "dash", type: "feature", blocks: [{ block_type: "activation", data: {} }] }),
    fiche({ key: "gap", type: "feature", blocks: [{ block_type: "coverage", data: { gaps: [{ text: "t", missing: "m", brick: "timing" }] } }] }),
    fiche({ key: "prose", type: "feature" }),
    fiche({ key: "fire", type: "spell", sourceRaw: { level: 0 }, blocks: [{ block_type: "effects", data: {} }] }),
    fiche({
      key: "human",
      type: "species",
      blocks: [{ block_type: "species_traits", data: { traits: [{ kind: "rule", key: "dash" }, { kind: "rule", key: "gap" }] } }],
    }),
    fiche({ key: "oath-of-devotion", type: "subclass" }),
    fiche({ key: "devotion-x", type: "feature", sourceRaw: { subclass: { index: "oath-of-devotion" } }, blocks: [{ block_type: "activation", data: {} }] }),
    fiche({
      key: "orc",
      type: "monster",
      blocks: [
        { block_type: "actions", data: { actions: [{ name: "Hache", description: "", attack_bonus: 5 }, { name: "Cri", description: "" }] } },
        { block_type: "traits", data: { traits: [{ name: "Agressif", description: "" }] } },
      ],
    }),
    fiche({ key: "blinded", type: "condition" }),
    fiche({ key: "lore", type: "background" }),
  ];
  const rows = assembleCoverage(entries);
  const de = (k: string) => rows.find((r) => r.key === k)!;

  it("recoupe coverageOf pour une aptitude et un sort", () => {
    expect(de("dash").result).toEqual(coverageOf({ category: "feature", blockTypes: ["activation"], gaps: [] }));
    expect(de("gap").result.state).toBe("partial");
    expect(de("prose").result.state).toBe("unevaluated");
    expect(de("fire").result.state).toBe("playable");
    expect(de("fire").level).toBe(0);
  });
  it("agrège une espèce par les fiches citées", () => {
    expect(de("human").result.state).toBe("partial");
    expect(de("human").result.gaps[0]?.brick).toBe("timing");
  });
  it("agrège une sous-classe par source_raw.subclass.index", () => {
    expect(de("oath-of-devotion").result.state).toBe("playable");
  });
  it("lit un monstre : une action sans chiffre et un trait", () => {
    expect(de("orc").result.gaps.map((g) => g.brick)).toEqual(["monster_action", "monster_trait"]);
  });
  it("V4-258 : une créature convoquée dont le moteur joue les traits et les actions n'a plus de lacune ; ce qu'il ne lit pas en reste une", () => {
    const fiche = (traits: unknown[], actions: unknown[]): ReportEntry => ({
      id: "e", key: "esprit-invente", type: "monster", name: "Esprit inventé", sourceRaw: null,
      blocks: [
        { block_type: "stat_block", data: { profile_formulas: { base_level: 3, multiattack_count: { op: "num", value: 2 } } } },
        { block_type: "traits", data: { traits } },
        { block_type: "actions", data: { actions } },
      ],
    });
    const lacunes = (e: ReportEntry) => assembleCoverage([e])[0]!.result.gaps.map((g) => g.text);
    const baume = { id: "baume", name: "Baume (1/jour)", description: "", play: { cost: "action", usage: { kind: "per_day", times: 1 }, effects: [{ action: "heal", who: "target", amount: { op: "dice", count: 1, faces: 8 } }] } };
    const colere = { id: "colere", name: "Colère", description: "", play: { cost: "reaction", riposte: { attack: "Coup" } } };
    expect(lacunes(fiche([{ name: "Tactique de meute", description: "" }, { name: "Repli aérien", description: "" }, { name: "Braise", description: "", passive: [{}] }], [{ name: "Attaques multiples", description: "deux coups" }, baume, colere]))).toEqual([]);
    expect(lacunes(fiche([{ name: "Humeur sombre", description: "" }], [{ name: "Grimace", description: "Il grimace." }]))).toEqual(["Grimace", "Humeur sombre"]);
  });
  it("une sous-classe compte les fiches qu'elle cite (V4-57) : mécanique ou sorts toujours préparés sur la fiche, jouable ; sans rien, non évaluée", () => {
    const lignes = assembleCoverage([
      fiche({
        key: "draconic-sorcery",
        type: "subclass",
        blocks: [
          {
            block_type: "subclass_features",
            data: {
              features: [
                { feature: "draconic-sorcery-elemental-affinity", level: 6 },
                { feature: "draconic-sorcery-draconic-spells", level: 3 },
                { feature: "draconic-sorcery-dragon-wings", level: 14 },
              ],
            },
          },
        ],
      }),
      fiche({
        key: "draconic-sorcery-elemental-affinity",
        type: "feature",
        blocks: [{ block_type: "modifiers", data: { modifiers: [{ target: "resist.fire", op: "add", value: 1 }] } }],
      }),
      fiche({
        key: "draconic-sorcery-draconic-spells",
        type: "feature",
        blocks: [{ block_type: "granted_spells", data: { spells: [{ key: "chromatic-orb", at_level: 3, always_prepared: true }] } }],
      }),
      fiche({ key: "draconic-sorcery-dragon-wings", type: "feature" }),
    ]);
    const etat = (k: string) => lignes.find((r) => r.key === k)?.result.state;
    expect(etat("draconic-sorcery-elemental-affinity")).toBe("playable");
    expect(etat("draconic-sorcery-draconic-spells")).toBe("playable");
    expect(etat("draconic-sorcery-dragon-wings")).toBe("unevaluated");
    expect(etat("draconic-sorcery")).toBe("partial");
  });
  it("une aptitude que le moteur joue en code (maîtrise des armes, choix de la sous-classe) est jouable sans bloc ; une voisine reste non évaluée", () => {
    const lignes = assembleCoverage([
      fiche({ key: "fighter-weapon-mastery", type: "feature" }),
      fiche({ key: "rogue-weapon-mastery", type: "feature" }),
      fiche({ key: "fighter-subclass", type: "feature" }),
      fiche({ key: "wizard-subclass", type: "feature" }),
      fiche({ key: "fighter-tactical-mind", type: "feature" }),
      fiche({ key: "rogue-ability-score-improvement", type: "feature" }),
      // Une lacune déclarée l'emporte : la règle reste partielle.
      fiche({ key: "paladin-weapon-mastery", type: "feature", blocks: [{ block_type: "coverage", data: { gaps: [{ text: "x", missing: "y", brick: "other" }] } }] }),
    ]);
    const etat = (k: string) => lignes.find((r) => r.key === k)?.result.state;
    expect(etat("fighter-weapon-mastery")).toBe("playable");
    expect(etat("rogue-weapon-mastery")).toBe("playable");
    expect(etat("fighter-subclass")).toBe("playable");
    expect(etat("wizard-subclass")).toBe("playable");
    expect(etat("fighter-tactical-mind")).toBe("unevaluated");
    expect(etat("rogue-ability-score-improvement")).toBe("playable");
    expect(etat("paladin-weapon-mastery")).toBe("partial");
  });
  it("un état du moteur est jouable ; un historique est hors du compte", () => {
    expect(de("blinded").result.state).toBe("playable");
    expect(de("lore").result.state).toBe("out_of_scope");
  });
});

describe("formatCoverageReport", () => {
  const rows = assembleCoverage([
    fiche({ key: "a", type: "feature", name: "Alpha", sourceRaw: { level: { index: "fighter-2" } } }),
    fiche({ key: "b", type: "feature", name: "Bravo", sourceRaw: { level: 9 }, blocks: [{ block_type: "coverage", data: { gaps: [{ text: "limite", missing: "m", brick: "scaling" }] } }] }),
  ]);
  const md = formatCoverageReport(rows, "2026-11-16", "npx tsx scripts/couverture-srd.ts");
  it("porte la date sur une seule ligne, la commande, et les tableaux", () => {
    expect(md.split("\n").filter((l) => l.includes("2026-11-16"))).toHaveLength(1);
    expect(md).toContain("npx tsx scripts/couverture-srd.ts");
    expect(md).toContain("| Aptitudes et dons |");
    expect(md).toContain("scaling");
    expect(md).toContain("limite");
  });
  it("met en « fréquentes d'abord » les aptitudes de niveau 1 à 5 seulement", () => {
    const frequentes = md.split("## Fréquentes d'abord")[1] ?? "";
    expect(frequentes).toContain("Alpha");
    expect(frequentes).not.toContain("Bravo");
  });
  it("compte une lacune une seule fois, sur l'aptitude, même quand une espèce la reprend", () => {
    const avecEspece = assembleCoverage([
      fiche({ key: "souffle", type: "feature", blocks: [{ block_type: "coverage", data: { gaps: [{ text: "un seul jet", missing: "m", brick: "area_damage" }] } }] }),
      fiche({ key: "drakeide", type: "species", blocks: [{ block_type: "species_traits", data: { traits: [{ kind: "rule", key: "souffle" }] } }] }),
    ]);
    const texte = formatCoverageReport(avecEspece, "2026-11-16", "x");
    expect(texte).toContain("| `area_damage` (");
    expect(texte.split("\n").find((l) => l.startsWith("| `area_damage`"))).toMatch(/\| 1 \|$/);
  });
  it("est stable : même entrée, même sortie", () => {
    expect(formatCoverageReport([...rows].reverse(), "2026-11-16", "x")).toBe(formatCoverageReport(rows, "2026-11-16", "x"));
  });
});

describe("classesOfEntry", () => {
  it("lit la classe d'une aptitude (class.index) et les classes d'un sort (classes[].index)", () => {
    expect(classesOfEntry({ class: { index: "rogue" } })).toEqual(["rogue"]);
    expect(classesOfEntry({ classes: [{ index: "wizard" }, { index: "sorcerer" }] })).toEqual(["sorcerer", "wizard"]);
  });
  it("rend une liste vide sans classe", () => {
    expect(classesOfEntry({})).toEqual([]);
    expect(classesOfEntry(null)).toEqual([]);
  });
});

describe("formatCoverageReport, par classe et par niveau (V4-30)", () => {
  const rows = assembleCoverage([
    fiche({ key: "rogue-sneak-attack", type: "feature", name: "Attaque sournoise", sourceRaw: { class: { index: "rogue" }, level: { index: "rogue-1" } } }),
    fiche({
      key: "rogue-expertise",
      type: "feature",
      name: "Expertise",
      sourceRaw: { class: { index: "rogue" }, level: { index: "rogue-1" } },
      blocks: [{ block_type: "modifiers", data: {} }],
    }),
    fiche({
      key: "thief-fast-hands",
      type: "feature",
      name: "Mains lestes",
      sourceRaw: { class: { index: "rogue" }, level: { index: "rogue-3" }, subclass: { index: "thief" } },
    }),
    fiche({ key: "thief", type: "subclass", name: "Voleur", sourceRaw: { class: { index: "rogue" } } }),
    fiche({ key: "fire-bolt", type: "spell", name: "Trait de feu", sourceRaw: { level: 0, classes: [{ index: "wizard" }] }, blocks: [{ block_type: "effects", data: {} }] }),
    fiche({ key: "sleep", type: "spell", name: "Sommeil", sourceRaw: { level: 1, classes: [{ index: "wizard" }, { index: "bard" }] } }),
    fiche({ key: "alert", type: "feature", name: "Vigilant", sourceRaw: {} }),
    // Un fantôme de la fusion 2014 → 2024 : même aptitude, clé 2014, hors du compte par classe.
    fiche({ key: "sneak-attack", type: "feature", name: "Attaque sournoise", sourceRaw: { url: "/api/2014/features/sneak-attack", class: { index: "rogue" }, level: 1 } }),
  ]);
  const md = formatCoverageReport(rows, "2026-12-09", "x");
  const section = md.split("## Par classe et par niveau")[1]?.split("\n## ")[0] ?? "";
  const classe = (titre: string) => section.split(`### ${titre}`)[1]?.split("\n### ")[0] ?? "";

  it("ouvre une section par classe, dans l'ordre du SRD, avec le total des aptitudes jouables", () => {
    expect(section).toContain("### Roublard");
    expect(section.indexOf("### Barde")).toBeLessThan(section.indexOf("### Roublard"));
    expect(classe("Roublard")).toContain("aptitudes : 1 jouable(s) sur 3");
  });
  it("ventile les aptitudes par niveau et nomme celles qui ne sont pas jouables, sous-classe marquée", () => {
    const r = classe("Roublard");
    expect(r).toMatch(/\| 1 \| 1 \| 0 \| 1 \| Attaque sournoise \|/);
    expect(r).toMatch(/\| 3 \| 0 \| 0 \| 1 \| Mains lestes \(Voleur\) \|/);
    expect(r).not.toContain("Vigilant");
  });
  it("compte les sorts de la classe par niveau de sort", () => {
    const m = classe("Magicien");
    expect(m).toMatch(/\| 0 \| 1 \| 1 \| 100 % \|/);
    expect(m).toMatch(/\| 1 \| 0 \| 1 \| 0 % \|/);
    expect(classe("Barde")).toMatch(/\| 1 \| 0 \| 1 \| 0 % \|/);
    expect(classe("Roublard")).not.toContain("Niveau de sort");
  });
  it("écarte les aptitudes héritées du SRD 2014 et les compte à part", () => {
    expect(classe("Roublard")).toContain("aptitudes : 1 jouable(s) sur 3");
    expect(classe("Roublard")).toContain("1 fiche(s) d'aptitude héritée(s) du SRD 2014");
  });
  it("une classe sans aucune fiche est annoncée comme telle", () => {
    expect(classe("Moine")).toContain("Aucune fiche");
  });
});

describe("assembleCoverage : une aptitude qui n'est qu'un choix de don (V4-133, Faveur épique)", () => {
  const choixDeFaveur = { block_type: "choices", data: { grants: [{ id: "feat", from: { kind: "feat", category: "epic-boon" } }] } };
  const faveur = (key: string, autres: { block_type: string; data: unknown }[] = []) =>
    fiche({ key, type: "feat", blocks: [{ block_type: "feat", data: { category: "epic-boon" } }, ...autres] });
  const general = fiche({ key: "alert", type: "feat", blocks: [{ block_type: "feat", data: { category: "general" } }] });

  it("jouable quand chaque don offert l'est", () => {
    const rows = assembleCoverage([
      fiche({ key: "x-epic-boon", type: "feature", blocks: [choixDeFaveur] }),
      faveur("boon-a", [{ block_type: "modifiers", data: {} }]),
      faveur("boon-b", [{ block_type: "activation", data: {} }]),
      general,
    ]);
    expect(rows.find((r) => r.key === "x-epic-boon")!.result).toEqual({ state: "playable", gaps: [] });
  });

  it("partielle sinon, ses manques nommés par don, sans recompter leurs lacunes au total par brique", () => {
    const rows = assembleCoverage([
      fiche({ key: "x-epic-boon", type: "feature", blocks: [choixDeFaveur] }),
      faveur("boon-a", [{ block_type: "modifiers", data: {} }]),
      faveur("boon-c", [{ block_type: "coverage", data: { gaps: [{ text: "se téléporter", missing: "m", brick: "timing" }] } }]),
    ]);
    const ligne = rows.find((r) => r.key === "x-epic-boon")!;
    expect(ligne.result.state).toBe("partial");
    expect(ligne.result.gaps).toEqual([{ brick: "timing", text: "boon-c : se téléporter" }]);
    const md = formatCoverageReport(rows, "2026-12-10", "cmd");
    expect(md.split("\n").find((l) => l.startsWith("| `timing`"))).toMatch(/\| 1 \|$/);
  });

  it("en base, un don est une fiche de type `feature` qui porte un bloc `feat` : il compte aussi", () => {
    const rows = assembleCoverage([
      fiche({ key: "x-epic-boon", type: "feature", blocks: [choixDeFaveur] }),
      fiche({ key: "boon-a", type: "feature", blocks: [{ block_type: "feat", data: { category: "epic-boon" } }, { block_type: "modifiers", data: {} }] }),
    ]);
    expect(rows.find((r) => r.key === "x-epic-boon")!.result).toEqual({ state: "playable", gaps: [] });
  });

  it("un choix qui n'offre aucun don connu reste non évalué", () => {
    const rows = assembleCoverage([fiche({ key: "x-epic-boon", type: "feature", blocks: [choixDeFaveur] })]);
    expect(rows.find((r) => r.key === "x-epic-boon")!.result.state).toBe("unevaluated");
  });
});
