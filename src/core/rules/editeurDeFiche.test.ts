import { describe, expect, it } from "vitest";
import { avecAptitudesNommees, clesDesNouvellesAptitudes, construireFiche, erreursDesAptitudes, memeDonnee, nouvellesAptitudesDe, planDeSurcharge } from "./editeurDeFiche";

const incantation = {
  level: 0,
  school: "Evocation",
  classes: ["sorcerer", "wizard"],
  casting_time: { unit: "action", amount: 1 },
  range: { kind: "distance", value: 36, unit: "m" },
  duration: { unit: "instantaneous" },
  concentration: false,
  components: ["V", "S"],
  ritual: false,
};

const effetsTraitDeFeu = {
  targets: { kind: "creature" },
  effects: [
    {
      action: "attack",
      who: "target",
      reach: "ranged",
      source: "spell",
      bonus: { op: "ref", name: "spell_attack_bonus" },
      on_hit: [{ action: "deal_damage", who: "target", amount: { op: "dice", count: 1, faces: 10 }, damage_type: "fire" }],
    },
  ],
};

describe("construireFiche", () => {
  it("construit un sort jouable : nom nettoyé, blocs validés et relus par leur schéma", () => {
    const r = construireFiche({
      entryType: "spell",
      name: "  Trait de feu ",
      blocks: [
        { block_type: "spell_casting", data: incantation },
        { block_type: "effects", data: effetsTraitDeFeu },
      ],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.fiche.name).toBe("Trait de feu");
    expect(r.fiche.entry_type).toBe("spell");
    expect(r.fiche.blocks.map((b) => b.block_type)).toEqual(["spell_casting", "effects"]);
    // Les valeurs par défaut du schéma sont posées (durable_effects, variants).
    expect(r.fiche.blocks[1].data).toMatchObject({ durable_effects: [], variants: null });
  });

  it("refuse un nom vide", () => {
    const r = construireFiche({ entryType: "spell", name: "   ", blocks: [{ block_type: "spell_casting", data: incantation }] });
    expect(r).toEqual({ ok: false, erreurs: [{ bloc: null, message: "Donne un nom à la fiche." }] });
  });

  it("refuse un type de fiche inconnu", () => {
    const r = construireFiche({ entryType: "grimoire", name: "X", blocks: [] });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.erreurs[0]).toEqual({ bloc: null, message: "Type de fiche inconnu : « grimoire »." });
  });

  it("dit quel bloc requis manque", () => {
    const r = construireFiche({ entryType: "spell", name: "Sans incantation", blocks: [{ block_type: "description", data: { segments: [{ text: "Un sort." }] } }] });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.erreurs).toEqual([{ bloc: "spell_casting", message: "Bloc requis manquant." }]);
  });

  it("refuse un bloc inconnu ou répété", () => {
    const r = construireFiche({
      entryType: "spell",
      name: "Doublon",
      blocks: [
        { block_type: "spell_casting", data: incantation },
        { block_type: "spell_casting", data: incantation },
        { block_type: "grimoire", data: {} },
      ],
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.erreurs).toEqual([
      { bloc: "spell_casting", message: "Ce bloc est en double." },
      { bloc: "grimoire", message: "Type de bloc inconnu." },
    ]);
  });

  it("rend chaque erreur de schéma avec son bloc et son chemin, sans s'arrêter à la première", () => {
    const r = construireFiche({
      entryType: "spell",
      name: "Cassé",
      blocks: [
        { block_type: "spell_casting", data: { ...incantation, level: 12 } },
        { block_type: "effects", data: { ...effetsTraitDeFeu, targets: { kind: "creature", range: { value: 36, unit: "m" } } } },
      ],
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.erreurs.map((e) => e.bloc)).toEqual(["spell_casting", "effects"]);
    expect(r.erreurs[0].message).toMatch(/^level : /);
    expect(r.erreurs[1].message).toContain("La portée d'un sort vit dans `spell_casting`");
  });
});

describe("memeDonnee", () => {
  it("ignore l'ordre des clés, pas celui des listes", () => {
    expect(memeDonnee({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1 })).toBe(true);
    expect(memeDonnee({ c: [1, 2] }, { c: [2, 1] })).toBe(false);
    expect(memeDonnee({ a: 1 }, { a: 1, b: undefined })).toBe(true);
    expect(memeDonnee(null, null)).toBe(true);
    expect(memeDonnee({ a: 1 }, null)).toBe(false);
  });
});

describe("planDeSurcharge", () => {
  const dessous = new Map<string, unknown>([
    ["spell_casting", incantation],
    ["effects", effetsTraitDeFeu],
    ["description", { segments: [{ text: "Un trait." }] }],
  ]);

  it("ne réécrit rien quand le brouillon est la fiche d'en dessous", () => {
    const plan = planDeSurcharge({
      dessous,
      propres: new Set(),
      blocs: [...dessous].map(([block_type, data]) => ({ block_type, data })),
    });
    expect(plan).toEqual([]);
  });

  it("remplace un bloc changé, ajoute un bloc nouveau, retire un bloc enlevé", () => {
    const plan = planDeSurcharge({
      dessous,
      propres: new Set(),
      blocs: [
        { block_type: "spell_casting", data: { ...incantation, range: { kind: "distance", value: 45, unit: "m" } } },
        { block_type: "effects", data: effetsTraitDeFeu },
        { block_type: "scaling", data: { axis: "character_level", base: 1, rule: null, table: { "1": "1d10", "5": "2d10" } } },
      ],
    });
    expect(plan).toEqual([
      { blockType: "spell_casting", action: "replace_block", data: { ...incantation, range: { kind: "distance", value: 45, unit: "m" } } },
      { blockType: "scaling", action: "add_block", data: { axis: "character_level", base: 1, rule: null, table: { "1": "1d10", "5": "2d10" } } },
      { blockType: "description", action: "remove_block", data: null },
    ]);
  });

  it("rétablit un bloc revenu à l'identique alors que la variante le surchargeait", () => {
    const plan = planDeSurcharge({
      dessous,
      propres: new Set(["effects"]),
      blocs: [...dessous].map(([block_type, data]) => ({ block_type, data })),
    });
    expect(plan).toEqual([{ blockType: "effects", action: "replace_block", data: effetsTraitDeFeu }]);
  });

  it("annule l'ajout d'un bloc que la variante seule portait", () => {
    const plan = planDeSurcharge({
      dessous,
      propres: new Set(["scaling"]),
      blocs: [...dessous].map(([block_type, data]) => ({ block_type, data })),
    });
    expect(plan).toEqual([{ blockType: "scaling", action: "remove_block", data: null }]);
  });
});

describe("les aptitudes nouvelles d'une sous-classe (V4-63, PR 3)", () => {
  const blocs = [
    {
      block_type: "subclass_features",
      data: {
        features: [
          { feature: "nouvelle:1", level: 3 },
          { feature: "nouvelle:2", level: 3 },
          { feature: "existante", level: 9 },
        ],
        nouvelles: [
          { ref: "nouvelle:1", name: "Ruse arcanique", text: "Vous trompez." },
          { ref: "nouvelle:2", name: "Ruse arcanique", text: "" },
        ],
      },
    },
  ];

  it("lit les aptitudes nouvelles, leur donne une clé libre, et les cite par cette clé", () => {
    const nouvelles = nouvellesAptitudesDe(blocs);
    expect(nouvelles.map((n) => n.ref)).toEqual(["nouvelle:1", "nouvelle:2"]);
    const cles = clesDesNouvellesAptitudes("arnaqueur", nouvelles, new Set(["arnaqueur-ruse-arcanique"]));
    expect([...cles.values()]).toEqual(["arnaqueur-ruse-arcanique-2", "arnaqueur-ruse-arcanique-3"]);
    const ecrits = avecAptitudesNommees(blocs, cles);
    expect(ecrits[0]!.data).toEqual({
      features: [
        { feature: "arnaqueur-ruse-arcanique-2", level: 3 },
        { feature: "arnaqueur-ruse-arcanique-3", level: 3 },
        { feature: "existante", level: 9 },
      ],
    });
  });

  it("refuse une aptitude citée introuvable, et une nouvelle sans nom", () => {
    const nouvelles = [{ ref: "nouvelle:1", name: " ", text: "" }];
    expect(erreursDesAptitudes(blocs, nouvelles, new Set())).toEqual([
      { bloc: "subclass_features", message: "Donne un nom à chaque aptitude nouvelle." },
      { bloc: "subclass_features", message: "Aptitude introuvable : « nouvelle:2 »." },
      { bloc: "subclass_features", message: "Aptitude introuvable : « existante »." },
    ]);
  });
});

describe("les traits nouveaux d'une espèce (V4-63, PR 4)", () => {
  it("se lisent, prennent la clé de l'espèce, et sont cités par elle", () => {
    const blocs = [{ block_type: "species_traits", data: { traits: [{ kind: "rule", key: "nouvelle:1" }, { kind: "rule", key: "darkvision" }], nouvelles: [{ ref: "nouvelle:1", name: "Peau d'écorce", text: "" }] } }];
    const nouvelles = nouvellesAptitudesDe(blocs);
    const cles = clesDesNouvellesAptitudes("sylvain", nouvelles, new Set());
    expect(avecAptitudesNommees(blocs, cles)[0]!.data).toEqual({ traits: [{ kind: "rule", key: "sylvain-peau-d-ecorce" }, { kind: "rule", key: "darkvision" }] });
    expect(erreursDesAptitudes(blocs, nouvelles, new Set(["darkvision"]))).toEqual([]);
    expect(erreursDesAptitudes(blocs, nouvelles, new Set())).toEqual([{ bloc: "species_traits", message: "Aptitude introuvable : « darkvision »." }]);
  });
});

describe("les aptitudes nouvelles d'une classe (V4-63, PR 7)", () => {
  it("se citent dans les niveaux de la table de progression, et seulement là", () => {
    const blocs = [
      {
        block_type: "class_progression",
        data: {
          max_level: 20,
          columns: [],
          rows: [
            { level: 1, prof_bonus: 2, features: [{ feature: "nouvelle:1" }, { feature: "barbarian-rage" }] },
            { level: 2, prof_bonus: 2, features: [{ feature: "nouvelle:1" }], class_specific_rages: 2 },
            { level: 3, prof_bonus: 2 },
          ],
          nouvelles: [{ ref: "nouvelle:1", name: "Chant du fer", text: "Vous chantez." }],
        },
      },
    ];
    const nouvelles = nouvellesAptitudesDe(blocs);
    expect(nouvelles).toEqual([{ ref: "nouvelle:1", name: "Chant du fer", text: "Vous chantez." }]);
    const cles = clesDesNouvellesAptitudes("forgeron", nouvelles, new Set());
    expect(avecAptitudesNommees(blocs, cles)[0]!.data).toEqual({
      max_level: 20,
      columns: [],
      rows: [
        { level: 1, prof_bonus: 2, features: [{ feature: "forgeron-chant-du-fer" }, { feature: "barbarian-rage" }] },
        { level: 2, prof_bonus: 2, features: [{ feature: "forgeron-chant-du-fer" }], class_specific_rages: 2 },
        { level: 3, prof_bonus: 2 },
      ],
    });
    expect(erreursDesAptitudes(blocs, nouvelles, new Set(["barbarian-rage"]))).toEqual([]);
    expect(erreursDesAptitudes(blocs, nouvelles, new Set())).toEqual([{ bloc: "class_progression", message: "Aptitude introuvable : « barbarian-rage »." }]);
  });
});
