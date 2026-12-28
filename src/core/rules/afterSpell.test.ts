import { describe, expect, it } from "vitest";
import { proposalsAfterSpell, spellCastMatches } from "./afterSpell";
import { zActivationBlockData, type ActivationBlockData } from "../schemas/rule-blocks/playable";

/**
 * V3.1-205 — une utilisation proposée après un sort lancé : « Aussitôt après
 * avoir lancé un sort d'Enchantement ou d'Illusion par un emplacement de
 * sort… » (Magie envoûtante).
 */
const declencheur = { on: "spell_cast" as const, schools: ["Enchantment" as const, "Illusion" as const], with_slot: true };

describe("le déclencheur « après un sort lancé »", () => {
  it("un sort d'Enchantement lancé par un emplacement le déclenche", () => {
    expect(spellCastMatches(declencheur, { school: "Enchantment", slotLevel: 1 })).toBe(true);
    expect(spellCastMatches(declencheur, { school: "Illusion", slotLevel: 2 })).toBe(true);
  });

  it("pas un sort mineur (aucun emplacement)", () => {
    expect(spellCastMatches(declencheur, { school: "Enchantment", slotLevel: 0 })).toBe(false);
  });

  it("pas un sort d'une autre école", () => {
    expect(spellCastMatches(declencheur, { school: "Evocation", slotLevel: 3 })).toBe(false);
  });

  it("l'école se compare sans tenir compte de la casse ; une école inconnue ne déclenche rien", () => {
    expect(spellCastMatches(declencheur, { school: "enchantment", slotLevel: 1 })).toBe(true);
    expect(spellCastMatches(declencheur, { school: null, slotLevel: 1 })).toBe(false);
  });

  it("l'école traduite (fiche lue en français) se reconnaît : Enchantement, Invocation, Évocation", () => {
    expect(spellCastMatches(declencheur, { school: "Enchantement", slotLevel: 1 })).toBe(true);
    expect(spellCastMatches({ on: "spell_cast", schools: ["Conjuration"] }, { school: "Invocation", slotLevel: 1 })).toBe(true);
    expect(spellCastMatches({ on: "spell_cast", schools: ["Evocation"] }, { school: "Évocation", slotLevel: 1 })).toBe(true);
    expect(spellCastMatches({ on: "spell_cast", schools: ["Necromancy"] }, { school: "Nécromancie", slotLevel: 1 })).toBe(true);
  });

  it("sans école ni emplacement exigés : tout sort lancé, même mineur", () => {
    expect(spellCastMatches({ on: "spell_cast" }, { school: null, slotLevel: 0 })).toBe(true);
  });

  it("le schéma l'accepte, à côté du déclencheur « en réaction à un jet »", () => {
    const bloc = {
      activations: [
        { id: "envouter", label: { fr: "Envoûter" }, cost: { action: "free", resources: [] }, targets: { kind: "creature" }, effects: [], variants: null, trigger: declencheur },
      ],
    };
    expect(zActivationBlockData.safeParse(bloc).success).toBe(true);
    const ecoleInconnue = { activations: [{ ...bloc.activations[0], trigger: { on: "spell_cast", schools: ["Chronomancie"] } }] };
    expect(zActivationBlockData.safeParse(ecoleInconnue).success).toBe(false);
  });
});

describe("ce que la fiche propose après un sort", () => {
  const magie: ActivationBlockData = zActivationBlockData.parse({
    activations: [{ id: "envouter", label: { fr: "Envoûter" }, cost: { action: "free", resources: [] }, targets: { kind: "creature" }, effects: [], variants: null, trigger: declencheur }],
  });
  const mots: ActivationBlockData = zActivationBlockData.parse({
    activations: [
      {
        id: "mots",
        label: { fr: "Mots cinglants" },
        cost: { action: "reaction", resources: [] },
        targets: { kind: "enemy" },
        effects: [],
        variants: null,
        trigger: { on: "roll", roll: "attack", subject: "enemy", when: "rolled" },
        roll_operations: [{ op: "add_die", count: { op: "num", value: 1 }, faces: { op: "num", value: 6 }, sign: -1 }],
      },
    ],
  });
  const features: { key: string; label: string; activation?: ActivationBlockData }[] = [
    { key: "college-magie-envoutante", label: "Magie envoûtante", activation: magie },
    { key: "lore-cutting-words", label: "Mots cinglants", activation: mots },
    { key: "sans-activation", label: "Rien" },
  ];

  it("après charme-personne par un emplacement : Magie envoûtante, et elle seule", () => {
    expect(proposalsAfterSpell(features, { school: "Enchantment", slotLevel: 1 })).toEqual([
      { ruleKey: "college-magie-envoutante", activationId: "envouter", label: "Envoûter", featureLabel: "Magie envoûtante", cible: { porteeM: null, soiFauteDeCible: false } },
    ]);
  });

  it("après un sort mineur : rien", () => {
    expect(proposalsAfterSpell(features, { school: "Enchantment", slotLevel: 0 })).toEqual([]);
  });
});

describe("V4-197 (Bouffée de Sorcellerie sauvage) — une suite jouée d'office en solo", () => {
  it("`automatic` marque la proposition, après tout sort par un emplacement", () => {
    const bloc: ActivationBlockData = zActivationBlockData.parse({
      activations: [
        {
          id: "bouffee",
          label: { fr: "Bouffée" },
          cost: { action: "none", resources: [] },
          targets: { kind: "self" },
          effects: [{ action: "roll", label: "d20", formula: { op: "dice", count: 1, faces: 20 } }],
          variants: null,
          trigger: { on: "spell_cast", with_slot: true, automatic: true },
        },
      ],
    });
    const features = [{ key: "regle-maison-bouffee", label: "Bouffée", activation: bloc }];
    expect(proposalsAfterSpell(features, { school: "Evocation", slotLevel: 2 })).toEqual([{ ruleKey: "regle-maison-bouffee", activationId: "bouffee", label: "Bouffée", featureLabel: "Bouffée", dOffice: true }]);
    expect(proposalsAfterSpell(features, { school: "Evocation", slotLevel: 0 })).toEqual([]);
  });

  it("`class_list` : seulement un sort de la liste de cette classe", () => {
    const trigger = { on: "spell_cast" as const, with_slot: true, class_list: "sorcerer" };
    expect(spellCastMatches(trigger, { school: "Evocation", slotLevel: 3, classLists: ["sorcerer", "wizard"] })).toBe(true);
    expect(spellCastMatches(trigger, { school: "Evocation", slotLevel: 3, classLists: ["cleric"] })).toBe(false);
    expect(spellCastMatches(trigger, { school: "Evocation", slotLevel: 3 })).toBe(false);
  });
});
