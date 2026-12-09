import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseFormula } from "@/src/core/formula";
import { zStatBlockBlockData, type StatBlockBlockData } from "@/src/core/schemas/rule-blocks";
import { zActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import { planActivation } from "./activation";
import { creatureProfile, profileFormulaRefs, slotLevelsOfProfile, summonedCreatureKeys } from "./convocation";

/**
 * V4-117 (brique C15) — le profil d'une créature convoquée en formules.
 * Exemples du SRD 5.2.1 : l'esprit draconique (Convocation de dragon) et la
 * monture d'outre-monde (Appel de destrier).
 */
const f = parseFormula;

const espritDraconique: StatBlockBlockData = zStatBlockBlockData.parse({
  size: "Large",
  creature_type: "Dragon",
  alignment: "Neutral",
  armor_class: 19,
  hit_points: 50,
  hit_dice: "",
  speed: { walk: "30 ft.", fly: "60 ft.", swim: "30 ft." },
  abilities: { str: 19, dex: 14, con: 17, int: 10, wis: 14, cha: 14 },
  challenge_rating: 0,
  proficiency_bonus: 0,
  profile_formulas: {
    base_level: 5,
    armor_class: f("14 + {slot.level}"),
    hit_points: f("50 + 10 * ({slot.level} - 5)"),
    proficiency_bonus: f("{proficiency}"),
    attack_bonus: f("{spell_attack_bonus}"),
    save_dc: f("{spell_save_dc}"),
    multiattack_count: f("floor({slot.level} / 2)"),
  },
});

const montureDOutreMonde: StatBlockBlockData = zStatBlockBlockData.parse({
  size: "Large",
  creature_type: "Celestial, Fey, or Fiend",
  armor_class: 12,
  hit_points: 25,
  hit_dice: "",
  speed: { walk: "60 ft." },
  abilities: { str: 18, dex: 12, con: 14, int: 6, wis: 12, cha: 8 },
  challenge_rating: 0,
  proficiency_bonus: 0,
  profile_formulas: {
    base_level: 2,
    armor_class: f("10 + {slot.level}"),
    hit_points: f("5 + 10 * {slot.level}"),
    attack_bonus: f("{spell_attack_bonus}"),
    save_dc: f("{spell_save_dc}"),
  },
});

/** Les nombres d'un magicien de niveau 11 (maîtrise +4, Int +4). */
const lanceur = { proficiency: 4, spell_attack_bonus: 8, spell_save_dc: 16 };

describe("creatureProfile : le profil d'une convocation, calculé au lancer", () => {
  it("Convocation de dragon au niveau 6 : la CA et les PV suivent la formule, l'attaque et le DD sont ceux du lanceur", () => {
    expect(creatureProfile(espritDraconique, { ...lanceur, "slot.level": 6 })).toEqual({
      armor_class: 20,
      hit_points: 60,
      proficiency_bonus: 4,
      attack_bonus: 8,
      save_dc: 16,
      multiattack_count: 3,
    });
  });

  it("au niveau de base, le profil retrouve les nombres de la fiche", () => {
    const p = creatureProfile(espritDraconique, { ...lanceur, "slot.level": 5 });
    expect(p.armor_class).toBe(espritDraconique.armor_class);
    expect(p.hit_points).toBe(espritDraconique.hit_points);
    expect(p.multiattack_count).toBe(2);
  });

  it("Appel de destrier : 10 + niveau de CA, 5 + 10 par niveau de PV", () => {
    const p = creatureProfile(montureDOutreMonde, { ...lanceur, "slot.level": 4 });
    expect(p).toMatchObject({ armor_class: 14, hit_points: 45, attack_bonus: 8, save_dc: 16 });
    // Pas de formule de maîtrise ni de multiattaque : la fiche fait foi, ou rien.
    expect(p.proficiency_bonus).toBe(0);
    expect(p.multiattack_count).toBeNull();
  });

  it("sans lanceur (la carte du sort), ce qui dépend de lui reste inconnu au lieu d'être inventé", () => {
    const p = creatureProfile(espritDraconique, { "slot.level": 7 });
    expect(p).toEqual({ armor_class: 21, hit_points: 70, proficiency_bonus: null, attack_bonus: null, save_dc: null, multiattack_count: 3 });
  });

  it("une créature sans profil en formules garde ses nombres fixes", () => {
    const fixe: StatBlockBlockData = { ...espritDraconique, profile_formulas: undefined };
    expect(creatureProfile(fixe, { "slot.level": 9 })).toEqual({ armor_class: 19, hit_points: 50, proficiency_bonus: 0, attack_bonus: null, save_dc: null, multiattack_count: null });
  });

  it("des PV en dés comptent leur moyenne : le profil est le même pour tout le monde, sans tirage", () => {
    const des: StatBlockBlockData = { ...montureDOutreMonde, profile_formulas: { base_level: 2, hit_points: f("{slot.level}d10") } };
    expect(creatureProfile(des, { "slot.level": 2 }).hit_points).toBe(11);
  });

  it("des PV ou une CA qui tomberaient sous 1 restent à 1", () => {
    const negatif: StatBlockBlockData = { ...montureDOutreMonde, profile_formulas: { base_level: 1, hit_points: f("{slot.level} - 10"), armor_class: f("0") } };
    expect(creatureProfile(negatif, { "slot.level": 1 })).toMatchObject({ hit_points: 1, armor_class: 1 });
  });
});

describe("le sélecteur de la carte", () => {
  it("les niveaux d'emplacement possibles vont du niveau de base au 9", () => {
    expect(slotLevelsOfProfile(espritDraconique)).toEqual([5, 6, 7, 8, 9]);
    expect(slotLevelsOfProfile({ ...espritDraconique, profile_formulas: undefined })).toEqual([]);
  });

  it("les nombres que lit le profil : le niveau du sort, et ceux du lanceur", () => {
    expect(profileFormulaRefs(espritDraconique)).toEqual(["proficiency", "slot.level", "spell_attack_bonus", "spell_save_dc"]);
  });
});

describe("les convocations du SRD 2024 (data/srd)", () => {
  const CREATURES = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/summoned-creatures-2024.json"), "utf-8")) as Record<
    string,
    { record: { armor_class: { value: number }[]; hit_points: number; actions: unknown[] }; profile_formulas: Record<string, string | number>; fr: { blocks: { actions: { actions: unknown[] } } } }
  >;
  const JOUABLES = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, { activation?: unknown }>;

  /** Le bloc de stats que l'import tire de la fiche (mêmes champs que `statBlock` d'ingest-srd.ts). */
  function statDe(cle: string): StatBlockBlockData {
    const c = CREATURES[cle];
    const profile_formulas = Object.fromEntries(Object.entries(c.profile_formulas).map(([k, v]) => [k, typeof v === "string" ? f(v) : v]));
    return zStatBlockBlockData.parse({ ...espritDraconique, armor_class: c.record.armor_class[0].value, hit_points: c.record.hit_points, profile_formulas });
  }

  it("chaque profil se lit, et ses nombres fixes valent au niveau de base", () => {
    for (const cle of Object.keys(CREATURES).filter((k) => !k.startsWith("_"))) {
      const stat = statDe(cle);
      const base = stat.profile_formulas!.base_level;
      const p = creatureProfile(stat, { ...lanceur, "slot.level": base });
      expect([p.armor_class, p.hit_points], cle).toEqual([stat.armor_class, stat.hit_points]);
      expect(CREATURES[cle].fr.blocks.actions.actions, `${cle} : une action française par action anglaise`).toHaveLength(CREATURES[cle].record.actions.length);
    }
  });

  it("Convocation de dragon lancée au niveau 6 : l'esprit draconique a 20 de CA et 60 PV, et le bonus d'attaque du lanceur", () => {
    const bloc = zActivationBlockData.parse(JOUABLES["summon-dragon"].activation);
    const r = planActivation({
      block: bloc,
      activationId: "summon-dragon",
      actorId: "mage",
      targetIds: [],
      ctx: { actors: { mage: { conditions: [], features: [], numbers: lanceur } } },
      resources: [],
      used: {},
      budget: null,
      currentTurn: null,
      round: null,
      rng: { nextInt: () => 0 },
      slotLevel: 6,
    });
    if (!r.ok) throw new Error(r.reason);
    const convocation = r.plan.effects.find((e) => e.action === "summon");
    if (convocation?.action !== "summon") throw new Error("pas de convocation");
    expect(convocation.creature).toBe("draconic-spirit");
    expect(creatureProfile(statDe("draconic-spirit"), convocation.caster_numbers)).toMatchObject({ armor_class: 20, hit_points: 60, attack_bonus: 8, save_dc: 16, multiattack_count: 3 });
    // La concentration tient la convocation : sa fin la renvoie (effectExpiry → endFormsAndSummons).
    expect(r.plan.applied[0]).toMatchObject({ effectId: "summon-dragon-spirit", concentration: true });
  });

  it("Appel de destrier au niveau 4 : 14 de CA, 45 PV", () => {
    const bloc = zActivationBlockData.parse(JOUABLES["find-steed"].activation);
    const r = planActivation({ block: bloc, activationId: "find-steed", actorId: "paladin", targetIds: [], ctx: { actors: { paladin: { conditions: [], features: [], numbers: lanceur } } }, resources: [], used: {}, budget: null, currentTurn: null, round: null, rng: { nextInt: () => 0 }, slotLevel: 4 });
    if (!r.ok) throw new Error(r.reason);
    const convocation = r.plan.effects.find((e) => e.action === "summon");
    if (convocation?.action !== "summon") throw new Error("pas de convocation");
    expect(creatureProfile(statDe("otherworldly-steed"), convocation.caster_numbers)).toMatchObject({ armor_class: 14, hit_points: 45 });
  });
});

describe("summonedCreatureKeys", () => {
  it("trouve les créatures citées par les effets, variantes comprises, sans doublon", () => {
    expect(
      summonedCreatureKeys([
        { blockType: "description", data: { segments: [{ text: "summon" }] } },
        { blockType: "activation", data: { activations: [{ effects: [{ action: "summon", who: "self", creature: "draconic-spirit" }], variants: [{ effects: [{ action: "summon", who: "self", creature: "owl" }, { action: "summon", who: "self", creature: "draconic-spirit" }] }] }] } },
      ]),
    ).toEqual(["draconic-spirit", "owl"]);
    expect(summonedCreatureKeys([{ blockType: "effects", data: { effects: [{ action: "damage" }] } }])).toEqual([]);
  });
});
