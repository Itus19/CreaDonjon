import { describe, expect, it } from "vitest";
import { conditionsWithSource, etatsDeLaLanceuse, saveAutomaticallyFails, saveRuleOutcome, isCharmedBy, typesDeDegatsDuSort, clesDesEtatsAuLancer, etatsTenusDuLancer } from "./forcedSaveFailure";
import { zForcedSaveFailuresBlockData } from "../schemas/rule-blocks/blocks";

/**
 * V3.1-207 — « une créature Charmée par vous rate automatiquement son jet de
 * sauvegarde contre toute injonction que vous lancez » (Mante de majesté).
 */
const MANTE = zForcedSaveFailuresBlockData.parse({ failures: [{ spells: ["command"], target_condition: "charmed", imposed_by_caster: true }] });

describe("l'échec automatique d'une sauvegarde", () => {
  it("une injonction contre une créature charmée par la lanceuse échoue d'office", () => {
    expect(
      saveAutomaticallyFails(MANTE.failures, { spellKey: "command", casterId: "lyra", targetConditions: [{ key: "charmed", sourceId: "lyra" }] })
    ).toBe(true);
  });

  it("charmée par quelqu'un d'autre : la sauvegarde se lance", () => {
    expect(saveAutomaticallyFails(MANTE.failures, { spellKey: "command", casterId: "lyra", targetConditions: [{ key: "charmed", sourceId: "autre" }] })).toBe(false);
  });

  it("un autre sort, ou une cible non charmée : la sauvegarde se lance", () => {
    expect(saveAutomaticallyFails(MANTE.failures, { spellKey: "hold-person", casterId: "lyra", targetConditions: [{ key: "charmed", sourceId: "lyra" }] })).toBe(false);
    expect(saveAutomaticallyFails(MANTE.failures, { spellKey: "command", casterId: "lyra", targetConditions: [] })).toBe(false);
  });

  it("sans « imposé par la lanceuse », l'état suffit, d'où qu'il vienne ; sans source connue, il ne suffit pas quand elle est exigée", () => {
    const libre = [{ spells: ["command"], target_condition: "charmed", imposed_by_caster: false }];
    expect(saveAutomaticallyFails(libre, { spellKey: "command", casterId: "lyra", targetConditions: [{ key: "charmed", sourceId: null }] })).toBe(true);
    expect(saveAutomaticallyFails(MANTE.failures, { spellKey: "command", casterId: "lyra", targetConditions: [{ key: "charmed", sourceId: null }] })).toBe(false);
  });

  it("le schéma refuse une règle sans sort", () => {
    expect(zForcedSaveFailuresBlockData.safeParse({ failures: [{ spells: [], target_condition: "charmed", imposed_by_caster: true }] }).success).toBe(false);
  });
});

describe("les états de la cible, avec leur source", () => {
  const payload = (source: string, conditions: string[]) => ({
    effectId: "e",
    activationId: "envouter",
    source,
    conditions,
    endsOn: [],
    concentration: false,
    tokenGrants: null,
    tokenUsesLeft: 0,
    startedRound: null,
  });

  it("un état posé par un effet de règle porte sa source ; un état posé à la main n'en a pas", () => {
    expect(conditionsWithSource(["charmed", "prone"], [{ payload: payload("lyra", ["charmed"]) }])).toEqual([
      { key: "charmed", sourceId: "lyra" },
      { key: "prone", sourceId: null },
    ]);
  });

  it("un effet mal formé est ignoré, sans faire tomber la lecture", () => {
    expect(conditionsWithSource(["charmed"], [{ payload: { n_importe: "quoi" } }])).toEqual([{ key: "charmed", sourceId: null }]);
  });
});

describe("V3.1-191 — une sauvegarde contre vos sorts : désavantage, état de la lanceuse (Embuscade magique)", () => {
  // « Si vous jouissez de l'état Invisible quand vous lancez un sort sur une créature, cette créature est Désavantagée à ses jets de sauvegarde contre ce sort. »
  const EMBUSCADE = zForcedSaveFailuresBlockData.parse({ failures: [{ caster_condition: "invisible", imposed_by_caster: false, outcome: "disadvantage" }] });
  const tout = (sur: Partial<Parameters<typeof saveRuleOutcome>[1]>) => ({ spellKey: "hold-person", casterId: "rufus", targetConditions: [], casterConditions: [], ...sur });

  it("lanceuse invisible : désavantage, contre tous ses sorts (aucun sort nommé)", () => {
    expect(saveRuleOutcome(EMBUSCADE.failures, tout({ casterConditions: ["invisible"] }))).toBe("disadvantage");
    expect(saveRuleOutcome(EMBUSCADE.failures, tout({ spellKey: "fireball", casterConditions: ["invisible"] }))).toBe("disadvantage");
  });

  it("lanceuse visible : rien", () => {
    expect(saveRuleOutcome(EMBUSCADE.failures, tout({}))).toBeNull();
  });

  it("l'échec d'office l'emporte sur le désavantage ; une règle ancienne (sans « outcome ») reste un échec d'office", () => {
    const deux = [...EMBUSCADE.failures, ...MANTE.failures];
    expect(saveRuleOutcome(deux, tout({ spellKey: "command", casterConditions: ["invisible"], targetConditions: [{ key: "charmed", sourceId: "rufus" }] }))).toBe("fail");
    expect(saveRuleOutcome(MANTE.failures, { spellKey: "command", casterId: "lyra", targetConditions: [{ key: "charmed", sourceId: "lyra" }], casterConditions: [] })).toBe("fail");
  });

  it("V4-197 : Cachée (Se cacher, règles 2024) compte comme Invisible pour la lanceuse", () => {
    expect(etatsDeLaLanceuse(["hidden", "prone"])).toEqual(["invisible", "prone"]);
    expect(etatsDeLaLanceuse(["Caché", "invisible"])).toEqual(["invisible"]);
    expect(saveRuleOutcome(EMBUSCADE.failures, tout({ casterConditions: etatsDeLaLanceuse(["hidden"]) }))).toBe("disadvantage");
  });

  it("le schéma exige au moins une condition, sur la cible ou sur la lanceuse", () => {
    expect(zForcedSaveFailuresBlockData.safeParse({ failures: [{ imposed_by_caster: false, outcome: "disadvantage" }] }).success).toBe(false);
  });
});

describe("V3.1-199 — un charmé n'attaque pas celle qui le charme", () => {
  const charme = { payload: { effectId: "e", activationId: "a", source: "lyra", conditions: ["charmed"], endsOn: [], concentration: false, tokenGrants: null, tokenUsesLeft: 0, startedRound: 1 } };

  it("charmé par la cible visée (l'une de ses clés) : vrai", () => {
    expect(isCharmedBy(["charmed"], [charme], ["participant:p1", "lyra"])).toBe(true);
  });

  it("charmé par quelqu'un d'autre, charmé à la main (source inconnue), ou pas charmé : faux", () => {
    expect(isCharmedBy(["charmed"], [charme], ["participant:p2"])).toBe(false);
    expect(isCharmedBy(["charmed"], [], ["lyra"])).toBe(false);
    expect(isCharmedBy([], [charme], ["lyra"])).toBe(false);
  });
});

/**
 * V4-197 (Auréole) — le Désavantage aux sauvegardes contre les sorts de feu ou radiants de la lanceuse, et contre une
 * activation de Conduit divin nommée, tant qu'elle porte l'effet et que la cible se tient dans son aura. Données inventées.
 */
describe("une sauvegarde changée selon les dégâts du sort ou l'activation nommée", () => {
  const regles = zForcedSaveFailuresBlockData.parse({
    failures: [
      { spell_damage_types: ["fire", "radiant"], caster_effect: "halo", within_own_aura: "halo-regle", imposed_by_caster: false, outcome: "disadvantage" },
      { channel_divinity: true, spells: ["eclat"], caster_effect: "halo", within_own_aura: "halo-regle", imposed_by_caster: false, outcome: "disadvantage" },
    ],
  }).failures;
  const base = { casterId: "c", targetConditions: [], casterConditions: [], casterEffects: ["halo"], withinAurasOf: ["halo-regle"] };

  it("un sort de feu : Désavantage ; un sort de froid ou aux dégâts inconnus : rien", () => {
    expect(saveRuleOutcome(regles, { ...base, spellKey: "boule", spellDamageTypes: ["fire"] })).toBe("disadvantage");
    expect(saveRuleOutcome(regles, { ...base, spellKey: "cone", spellDamageTypes: ["cold"] })).toBeNull();
    expect(saveRuleOutcome(regles, { ...base, spellKey: "cone" })).toBeNull();
  });

  it("l'activation de Conduit divin nommée seulement, et rien sans l'effet sur la lanceuse", () => {
    expect(saveRuleOutcome(regles, { ...base, spellKey: "eclat", channelDivinity: true })).toBe("disadvantage");
    expect(saveRuleOutcome(regles, { ...base, spellKey: "renvoi", channelDivinity: true })).toBeNull();
    expect(saveRuleOutcome(regles, { ...base, casterEffects: [], spellKey: "boule", spellDamageTypes: ["radiant"] })).toBeNull();
  });

  it("les types de dégâts d'un bloc d'effets, branches et variantes comprises", () => {
    const bloc = { effects: [{ action: "saving_throw", on_fail: [{ action: "deal_damage", damage_type: "fire" }] }], variants: [{ effects: [{ action: "deal_damage", damage_type: "cold" }] }] };
    expect(typesDeDegatsDuSort(bloc).sort()).toEqual(["cold", "fire"]);
  });

  describe("V4-197 (Embuscade magique) : l'état de la lanceuse au lancer tient pour le tour", () => {
    const regles = zForcedSaveFailuresBlockData.parse({ failures: [{ outcome: "disadvantage", caster_condition: "invisible", imposed_by_caster: false, for_the_turn: true }] }).failures;
    it("au lancer, Invisible : une clé par état tenu, datée du tour", () => {
      expect(clesDesEtatsAuLancer(regles, "boule-de-feu", ["invisible", "prone"])).toEqual(["etat-au-lancer:boule-de-feu:invisible"]);
    });
    it("sans l'état au lancer, ou sans `for_the_turn`, rien n'est gardé", () => {
      expect(clesDesEtatsAuLancer(regles, "boule-de-feu", [])).toEqual([]);
      const sansTour = zForcedSaveFailuresBlockData.parse({ failures: [{ outcome: "disadvantage", caster_condition: "invisible", imposed_by_caster: false }] }).failures;
      expect(clesDesEtatsAuLancer(sansTour, "boule-de-feu", ["invisible"])).toEqual([]);
    });
    it("une règle qui nomme ses sorts ne garde que pour eux", () => {
      const nommee = zForcedSaveFailuresBlockData.parse({ failures: [{ spells: ["sommeil"], caster_condition: "invisible", imposed_by_caster: false, for_the_turn: true }] }).failures;
      expect(clesDesEtatsAuLancer(nommee, "boule-de-feu", ["invisible"])).toEqual([]);
    });
    it("plus tard dans le même tour, l'état revient pour ce sort seulement ; au tour suivant, plus rien", () => {
      const once = { "etat-au-lancer:boule-de-feu:invisible": "3:1" };
      expect(etatsTenusDuLancer(regles, "boule-de-feu", once, "3:1")).toEqual(["invisible"]);
      expect(etatsTenusDuLancer(regles, "toile", once, "3:1")).toEqual([]);
      expect(etatsTenusDuLancer(regles, "boule-de-feu", once, "4:1")).toEqual([]);
      expect(saveRuleOutcome(regles, { spellKey: "boule-de-feu", casterId: "x", targetConditions: [], casterConditions: etatsTenusDuLancer(regles, "boule-de-feu", once, "3:1") })).toBe("disadvantage");
    });
  });
});
