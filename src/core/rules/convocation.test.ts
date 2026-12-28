import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseFormula } from "@/src/core/formula";
import { zStatBlockBlockData, type StatBlockBlockData } from "@/src/core/schemas/rule-blocks";
import { actionsChiffrees, auraDeDebutDeTour, contreMarqueDeLEtiquette, fouleeDeLEsprit, varianteDeLEtiquette, volSansOpportunite, zoneDeTenebresDeFoulee } from "./convocation";
import { zActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import { planActivation } from "./activation";
import { actionsBonusDeMonture, genreDeMonture, niveauDuConvoque, typeDeDegatsDuGenre, attaquesDuConvoque, avecLaCreatureChoisie, choixDesEffets, convocationsDeLActivation, creatureAdmise, formesAuChoix, creatureProfile, entreesDeLaVariante, nomsDuConvoque, ordreAuConvoque, profileFormulaRefs, slotLevelsOfProfile, summonedCreatureKeys, varianteDuProfil } from "./convocation";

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
  speed: { walk: { value: 9, unit: "m" }, fly: { value: 18, unit: "m" }, swim: { value: 9, unit: "m" } },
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
  speed: { walk: { value: 18, unit: "m" } },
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

describe("V4-123 : les attaques d'une créature convoquée, depuis sa fiche", () => {
  const actions = [
    { name: "Attaques multiples", description: "L’esprit effectue autant d’attaques de Saignée que la moitié du niveau de ce sort." },
    { name: "Saignée", description: "Corps à corps : Bonus égal à votre modificateur d’attaque des sorts, allonge 3 m.", damage: [{ dice: f("1d6 + 4 + {slot.level}"), type: "Piercing" }] },
    { name: "Souffle", description: "JS Dextérité : DD égal à votre DD de sauvegarde des sorts, chaque créature dans un cône de 9 m.", damage: [{ dice: f("2d6") }] },
  ];

  it("Convocation de dragon au niveau 6 : trois Saignées à +8, 1d6 + 10 perforants ; le Souffle (une sauvegarde) n'est pas une attaque", () => {
    const refs = { ...lanceur, "slot.level": 6 };
    const r = attaquesDuConvoque(actions, creatureProfile(espritDraconique, refs), refs);
    expect(r.parTour).toBe(3);
    expect(r.attaques).toEqual([{ name: "Saignée", melee: true, ranged: false, attackBonus: 8, damage: [{ count: 1, faces: 6, bonus: 10, type: "piercing" }] }]);
  });

  it("sans bonus d'attaque connu (ni sur l'action, ni dans le profil), aucune attaque n'est inventée", () => {
    const r = attaquesDuConvoque(actions, creatureProfile(espritDraconique, { "slot.level": 6 }), { "slot.level": 6 });
    expect(r.attaques).toEqual([]);
  });

  it("une attaque à distance se lit dans le texte, en français comme en anglais", () => {
    const tir = [{ name: "Trait", description: "Ranged Attack Roll: bonus equals your spell attack modifier, range 150 feet.", damage: [{ dice: f("2d8 + {slot.level}"), type: "Force" }] }];
    const refs = { ...lanceur, "slot.level": 3 };
    expect(attaquesDuConvoque(tir, creatureProfile(montureDOutreMonde, refs), refs).attaques[0]).toMatchObject({ melee: false, ranged: true, damage: [{ count: 2, faces: 8, bonus: 3, type: "force" }] });
  });
});

describe("V4-123 : l'ordre donné à une créature convoquée, lu dans la phrase", () => {
  const convoques = [{ id: "esprit", noms: ["Esprit draconique", "esprit", "dragon"] }];
  const cibles = [
    { id: "garde", noms: ["Garde", "garde"] },
    { id: "capitaine", noms: ["Capitaine Varn", "capitaine"] },
  ];

  it("« le dragon attaque le garde » : un ordre au convoqué, avec sa cible", () => {
    expect(ordreAuConvoque("Le dragon attaque le garde", convoques, cibles)).toEqual({ convoqueId: "esprit", cibleId: "garde" });
    expect(ordreAuConvoque("J'ordonne à l'esprit de frapper le capitaine !", convoques, cibles)).toEqual({ convoqueId: "esprit", cibleId: "capitaine" });
  });

  it("« le dragon se protège » : un ordre sans cible (il esquive)", () => {
    expect(ordreAuConvoque("le dragon recule et se protège", convoques, cibles)).toEqual({ convoqueId: "esprit", cibleId: null });
  });

  it("une phrase du personnage qui nomme le convoqué n'est pas un ordre", () => {
    expect(ordreAuConvoque("J'attaque le garde", convoques, cibles)).toBeNull();
    expect(ordreAuConvoque("Je soigne le dragon", convoques, cibles)).toBeNull();
    expect(ordreAuConvoque("Le dragon", convoques, cibles)).toBeNull();
  });
});

describe("V4-123 : les créatures d'une activation, et leurs noms dans la phrase", () => {
  it("lit les convocations de la première activation, le nombre évalué au lancer", () => {
    const activations = [{ effects: [{ action: "summon", creature: "draconic-spirit" }, { action: "apply_effect" }, { action: "summon", creature: "wolf", count: f("{slot.level} - 2") }] }];
    expect(convocationsDeLActivation(activations, { "slot.level": 5 })).toEqual([
      { creature: "draconic-spirit", count: 1 },
      { creature: "wolf", count: 3 },
    ]);
    expect(convocationsDeLActivation([], {})).toEqual([]);
  });

  it("nomme le convoqué par son nom, ses mots et ceux du sort", () => {
    expect(nomsDuConvoque("Esprit draconique", "Convocation de dragon")).toEqual(["Esprit draconique", "Esprit", "draconique", "dragon"]);
    expect(nomsDuConvoque("Destrier d'outre-monde", "Appel de destrier")).toEqual(["Destrier d'outre-monde", "Destrier", "outre", "monde", "destrier"]);
  });
});

describe("V4-121 : les variantes d'un profil de créature convoquée (brique commune `variants`)", () => {
  /** Une fiche d'exemple écrite pour le test (aucune fiche du Manuel) : un esprit de l'air ou de la terre. */
  const espritDExemple: StatBlockBlockData = zStatBlockBlockData.parse({
    size: "Medium",
    creature_type: "Elemental",
    armor_class: 13,
    hit_points: 30,
    hit_dice: "",
    speed: { walk: { value: 9, unit: "m" } },
    abilities: { str: 14, dex: 14, con: 14, int: 6, wis: 10, cha: 10 },
    challenge_rating: 0,
    proficiency_bonus: 0,
    profile_formulas: {
      base_level: 3,
      armor_class: f("10 + {slot.level}"),
      hit_points: f("30 + 10 * ({slot.level} - 3)"),
      attack_bonus: f("{spell_attack_bonus}"),
      multiattack_count: f("floor({slot.level} / 2)"),
      variants: [
        { id: "air", label: "Air", hit_points: f("20 + 10 * ({slot.level} - 3)"), speed: { fly: { value: 12, unit: "m" } }, damage_resistances: ["lightning"], traits: ["Vol agile"], damage_type: "lightning" },
        { id: "terre", label: "Terre", armor_class: f("12 + {slot.level}"), speed: { burrow: { value: 9, unit: "m" } }, traits: ["Peau de pierre"], actions: ["Écrasement"] },
      ],
    },
  });
  const actions = [
    { name: "Coup", description: "Corps à corps : bonus égal à votre modificateur d’attaque des sorts.", damage: [{ dice: f("1d8 + {slot.level}"), type: "bludgeoning" }] },
    { name: "Écrasement", description: "Corps à corps : bonus égal à votre modificateur d’attaque des sorts.", damage: [{ dice: f("2d6"), type: "bludgeoning" }] },
  ];
  const refs = { ...lanceur, "slot.level": 4 };

  it("V4-197 (Asservissement) : une variante peut donner des PV temporaires et un bonus contre une créature marquée par le maître", () => {
    const asservi = zStatBlockBlockData.parse({
      ...espritDExemple,
      profile_formulas: {
        ...espritDExemple.profile_formulas,
        variants: [{ id: "air-lie", label: "Air, lié", temp_hp: f("{class.warlock.level} + {ability.cha}"), bonus_vs_marked: { effect_prefix: "fleau-", dice: { count: 1, faces: 6 }, damage_type: "psychic" } }],
      },
    });
    const p = creatureProfile(asservi, { ...refs, "class.warlock.level": 14, "ability.cha": 5 }, "air-lie");
    expect(p.temp_hp).toBe(19);
    expect(p.bonus_vs_marked).toEqual({ effectPrefix: "fleau-", count: 1, faces: 6, damageType: "psychic" });
    expect(creatureProfile(espritDExemple, refs, "air").temp_hp).toBeUndefined();
    expect(creatureProfile(espritDExemple, refs, "air").bonus_vs_marked).toBeUndefined();
    expect(contreMarqueDeLEtiquette(asservi, "Esprit (Air, lié)")).toEqual({ effectPrefix: "fleau-", count: 1, faces: 6, damageType: "psychic" });
    expect(contreMarqueDeLEtiquette(espritDExemple, "Esprit (Air)")).toBeNull();
  });

  it("la variante remplace la CA ou les PV de la formule, sinon la formule commune vaut", () => {
    expect(creatureProfile(espritDExemple, refs, "air")).toMatchObject({ armor_class: 14, hit_points: 30 });
    expect(creatureProfile(espritDExemple, refs, "terre")).toMatchObject({ armor_class: 16, hit_points: 40 });
    expect(creatureProfile(espritDExemple, refs)).toMatchObject({ armor_class: 14, hit_points: 40 });
    expect(creatureProfile(espritDExemple, refs, "inconnue")).toMatchObject({ armor_class: 14, hit_points: 40 });
  });

  it("une action ou un trait nommé par une variante n'appartient qu'à elle ; le reste est commun", () => {
    expect(entreesDeLaVariante(actions, espritDExemple, "air").map((a) => a.name)).toEqual(["Coup"]);
    expect(entreesDeLaVariante(actions, espritDExemple, "terre").map((a) => a.name)).toEqual(["Coup", "Écrasement"]);
    expect(entreesDeLaVariante([{ name: "Vol agile" }, { name: "Peau de pierre" }, { name: "Sens aiguisés" }], espritDExemple, "air").map((t) => t.name)).toEqual(["Vol agile", "Sens aiguisés"]);
    // Sans variante choisie, tout est montré (la carte du sort, avant le choix).
    expect(entreesDeLaVariante(actions, espritDExemple, null)).toHaveLength(2);
  });

  it("les attaques suivent la variante : ses actions, et son type de dégâts", () => {
    const air = varianteDuProfil(espritDExemple, "air");
    const r = attaquesDuConvoque(entreesDeLaVariante(actions, espritDExemple, "air"), creatureProfile(espritDExemple, refs, "air"), refs, air);
    expect(r.attaques).toEqual([{ name: "Coup", melee: true, ranged: false, attackBonus: 8, damage: [{ count: 1, faces: 8, bonus: 4, type: "lightning" }] }]);
    expect(r.parTour).toBe(2);
    expect(varianteDuProfil(espritDExemple, "eau")).toBeNull();
  });

  it("les nombres lus par une variante comptent parmi ceux que le lancer doit fournir", () => {
    expect(profileFormulaRefs(espritDExemple)).toEqual(["slot.level", "spell_attack_bonus"]);
  });
});

describe("V4-121 : la variante d'une convocation lancée en solo, nommée dans la phrase", () => {
  const activations = [
    {
      effects: [],
      variants: [
        { id: "air", label: { fr: "Air" }, effects: [{ action: "summon", creature: "esprit-exemple", variant: "air" }] },
        { id: "terre", label: { fr: "Terre" }, effects: [{ action: "summon", creature: "esprit-exemple", variant: "terre" }] },
      ],
    },
  ];

  it("la variante nommée dans la phrase l'emporte ; sinon la première", () => {
    expect(convocationsDeLActivation(activations, {}, "je convoque un esprit de terre")).toEqual([{ creature: "esprit-exemple", count: 1, variant: "terre", varianteParDefaut: false }]);
    expect(convocationsDeLActivation(activations, {}, "je lance le sort")).toEqual([{ creature: "esprit-exemple", count: 1, variant: "air", varianteParDefaut: true }]);
  });

  it("V4-197 (Asservissement) : la forme qui a le plus de mots dans la phrase l'emporte sur sa jumelle", () => {
    const jumelles = [
      {
        effects: [],
        variants: [
          { id: "air", label: { fr: "Air" }, effects: [{ action: "summon", creature: "esprit-exemple", variant: "air" }] },
          { id: "terre", label: { fr: "Terre" }, effects: [{ action: "summon", creature: "esprit-exemple", variant: "terre" }] },
          { id: "terre-lie", label: { fr: "Terre, sans concentration" }, effects: [{ action: "summon", creature: "esprit-exemple", variant: "terre-lie" }] },
        ],
      },
    ];
    expect(convocationsDeLActivation(jumelles, {}, "un esprit de terre, sans concentration")[0]?.variant).toBe("terre-lie");
    expect(convocationsDeLActivation(jumelles, {}, "un esprit de terre")[0]?.variant).toBe("terre");
  });
});

describe("V4-122 : Appel de familier, une forme au choix parmi les bêtes du wiki", () => {
  const JOUABLES = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, { activation?: unknown }>;
  const bloc = zActivationBlockData.parse(JOUABLES["find-familiar"].activation);
  const activation = bloc.activations[0]!;
  const choix = choixDesEffets(activation.effects);
  const lancer = (effects: typeof activation.effects) =>
    planActivation({
      block: { ...bloc, activations: [{ ...activation, effects }] },
      activationId: "find-familiar",
      actorId: "mage",
      targetIds: [],
      ctx: { actors: { mage: { conditions: [], features: [], numbers: lanceur } } },
      resources: [],
      used: {},
      budget: null,
      currentTurn: null,
      round: null,
      rng: { nextInt: () => 0 },
      slotLevel: 1,
    });

  it("le SRD liste les onze formes du sort, et admet une autre bête de FP 0", () => {
    expect(choix?.keys).toEqual(["bat", "cat", "frog", "hawk", "lizard", "octopus", "owl", "rat", "raven", "spider", "weasel"]);
    expect(choix?.other).toEqual({ creature_type: "beast", cr_max: 0 });
    expect(formesAuChoix([{ blockType: "activation", data: bloc }])).toEqual([choix]);
    // Pas de carte « Chouette » en plus de la rangée de formes.
    expect(summonedCreatureKeys([{ blockType: "activation", data: bloc }])).toEqual([]);
  });

  it("une forme listée, ou une bête de FP 0 ; ni un esprit draconique, ni une bête de FP 1/4, ni une clé sans fiche", () => {
    expect(creatureAdmise(choix!, "cat", null)).toBe(true);
    expect(creatureAdmise(choix!, "crab", { creature_type: "Beast", challenge_rating: 0 })).toBe(true);
    expect(creatureAdmise(choix!, "draconic-spirit", { creature_type: "Dragon", challenge_rating: 0 })).toBe(false);
    expect(creatureAdmise(choix!, "wolf", { creature_type: "Beast", challenge_rating: 0.25 })).toBe(false);
    expect(creatureAdmise(choix!, "crab", null)).toBe(false);
    expect(creatureAdmise({ keys: ["owl"] }, "crab", { creature_type: "Beast", challenge_rating: 0 })).toBe(false);
  });

  it("lancé avec le chat : une seule convocation, le chat, qui remplace le familier précédent", () => {
    const r = lancer(avecLaCreatureChoisie(activation.effects, "cat"));
    if (!r.ok) throw new Error(r.reason);
    const convocations = r.plan.effects.filter((e) => e.action === "summon");
    expect(convocations).toHaveLength(1);
    expect(convocations[0]).toMatchObject({ creature: "cat", count: 1, replaces: true });
    expect(choixDesEffets(avecLaCreatureChoisie(activation.effects, "cat"))).toBeNull();
  });

  it("lancé sans choix (Compagnon sauvage) : la chouette, la forme par défaut", () => {
    const r = lancer(activation.effects);
    if (!r.ok) throw new Error(r.reason);
    expect(r.plan.effects.find((e) => e.action === "summon")).toMatchObject({ creature: "owl", replaces: true });
  });
});

describe("V4-184 — les actions bonus de la monture d'outre-monde", () => {
  const fichier = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/summoned-creatures-2024.json"), "utf8")) as Record<string, { record: { actions: { name: string; desc: string }[] }; fr: { blocks: { actions: { actions: { name: string; description: string }[] } } } }>;
  const fr = fichier["otherworldly-steed"]!.fr.blocks.actions.actions;
  const en = fichier["otherworldly-steed"]!.record.actions.map((a) => ({ name: a.name, description: a.desc }));
  it("le genre nommé par la phrase, céleste sinon", () => {
    expect(genreDeMonture("J'appelle une monture fiélonne")).toEqual({ genre: "fiend", nomme: true });
    expect(genreDeMonture("je lance Appel de destrier, une monture féerique")).toEqual({ genre: "fey", nomme: true });
    expect(genreDeMonture("je lance Appel de destrier")).toEqual({ genre: "celestial", nomme: false });
  });
  it("fiélonne : le Regard (Sagesse, le DD du lanceur, 18 m) ; céleste : le Contact (2d8 + niveau, 1,5 m)", () => {
    for (const actions of [fr, en]) {
      expect(actionsBonusDeMonture(actions, "fiend", { "slot.level": 3 }, 14)).toEqual([expect.objectContaining({ kind: "regard", ability: "wis", dc: 14, etat: "frightened" })]);
      const [soin] = actionsBonusDeMonture(actions, "celestial", { "slot.level": 3 }, 14);
      expect(soin).toMatchObject({ kind: "soin", count: 2, faces: 8, bonus: 3 });
      expect(soin!.portee).toBeCloseTo(1.5);
      expect(actionsBonusDeMonture(actions, "fey", { "slot.level": 3 }, 14)).toEqual([]);
    }
    expect(actionsBonusDeMonture(fr, "fiend", { "slot.level": 3 }, 14)[0]!.portee).toBe(18);
  });
});

describe("V4-184 — le Coup d'outre-monde selon le genre de la monture", () => {
  it("radiant, psychique ou nécrotique, en anglais comme en français", () => {
    const en = "Melee Attack Roll: Bonus equals your spell attack modifier, reach 5 ft. Hit: 1d8 plus the spell's level of Radiant (Celestial), Psychic (Fey), or Necrotic (Fiend) damage.";
    const fr = "Corps à corps : bonus égal à votre modificateur d’attaque des sorts, allonge 1,50 m. Touché : 1d8 plus le niveau du sort dégâts radiants (Céleste), psychiques (Fée) ou nécrotiques (Fiélon).";
    for (const t of [en, fr]) {
      expect(typeDeDegatsDuGenre(t, "celestial")).toBe("radiant");
      expect(typeDeDegatsDuGenre(t, "fey")).toBe("psychic");
      expect(typeDeDegatsDuGenre(t, "fiend")).toBe("necrotic");
    }
    expect(typeDeDegatsDuGenre("Hit: 1d6 Slashing damage.", "fiend")).toBeNull();
  });
});

describe("V4-197 — les actions d'une convocation chiffrées pour la table", () => {
  const stat = {
    size: "M", creature_type: "Bête", armor_class: 13, hit_points: 10, hit_dice: "d8", speed: {}, abilities: { str: 14, dex: 14, con: 15, int: 8, wis: 14, cha: 11 }, challenge_rating: 0, proficiency_bonus: 2,
    profile_formulas: { base_level: 0, attack_bonus: parseFormula("{spell_attack_bonus}"), variants: [{ id: "tranchante", label: "Tranchante", damage_type: "slashing" }] },
  } as unknown as StatBlockBlockData;
  const actions: { name: string; description: string; attack_bonus?: number; damage?: { dice: ReturnType<typeof parseFormula>; type?: string }[] }[] = [
    { name: "Frappe", description: "Corps à corps : bonus égal à votre modificateur d'attaque des sorts. Touché : 1d8 + 2 + votre modificateur de Sagesse.", damage: [{ dice: parseFormula("1d8 + 2 + {ability.wis}"), type: "bludgeoning" }] },
    { name: "Souffle", description: "Jet de sauvegarde de Dextérité : DD égal à votre DD de sauvegarde des sorts.", damage: [{ dice: parseFormula("2d6 + {slot.level}") }] },
  ];
  it("donne le bonus du profil, les dés sans référence, le type de la variante et le texte chiffré", () => {
    const [frappe, souffle] = actionsChiffrees(actions, stat, { spell_attack_bonus: 6, spell_save_dc: 14, "ability.wis": 3 }, "tranchante");
    expect(frappe).toMatchObject({ attack_bonus: 6, description: "Corps à corps : +6. Touché : 1d8 + 2 + 3.", damage: [{ type: "slashing" }] });
    expect(JSON.stringify(frappe!.damage![0]!.dice)).not.toContain("ref");
    // Une sauvegarde n'est pas une attaque ; le niveau du sort absent laisse sa formule.
    expect(souffle!.attack_bonus).toBeUndefined();
    expect(JSON.stringify(souffle!.damage![0]!.dice)).toContain("slot.level");
    expect(souffle!.description).toBe("Jet de sauvegarde de Dextérité : DD 14.");
  });
  it("sans profil en formules, rien ne change ; la variante se lit dans l'étiquette", () => {
    expect(actionsChiffrees(actions, { ...stat, profile_formulas: undefined }, { spell_attack_bonus: 6 }, null)).toEqual(actions);
    expect(varianteDeLEtiquette(stat, "Bête des roches (tranchante)")).toBe("tranchante");
    expect(varianteDeLEtiquette(stat, "Bête des roches")).toBeNull();
  });
});

describe("niveauDuConvoque (V4-166)", () => {
  it("retrouve le niveau du sort dans les PV maximum de la monture", () => {
    expect(niveauDuConvoque(montureDOutreMonde, lanceur, null, 25)).toBe(2);
    expect(niveauDuConvoque(montureDOutreMonde, lanceur, null, 45)).toBe(4);
  });

  it("se tait quand les PV ne disent rien : corrigés à la main, inconnus, ou plusieurs niveaux possibles", () => {
    expect(niveauDuConvoque(montureDOutreMonde, lanceur, null, 27)).toBeNull();
    expect(niveauDuConvoque(montureDOutreMonde, lanceur, null, null)).toBeNull();
    const fixe = { ...montureDOutreMonde, profile_formulas: { ...montureDOutreMonde.profile_formulas!, hit_points: undefined } };
    expect(niveauDuConvoque(fixe, lanceur, null, fixe.hit_points)).toBeNull();
  });
});

describe("V4-197 (Convocation d'aberration) : l'aura de début de tour d'une forme convoquée", () => {
  it("se lit dans le texte français de son trait, sinon rien", () => {
    const aura = { name: "Aura des échos", text: "Au début de son tour, s'il n'est pas Neutralisé, chaque créature autre que le lanceur à 3 m de lui fait un JS de Constitution contre le DD des sorts du lanceur ou subit 1d8 dégâts de tonnerre." };
    expect(auraDeDebutDeTour([{ name: "Autre", text: "Rien." }, aura])).toEqual({ nom: "Aura des échos", metres: 3, ability: "con", count: 1, faces: 8, type: "thunder" });
    expect(auraDeDebutDeTour([{ name: "Autre", text: "Rien." }])).toBeNull();
  });
});

describe("V4-197 — Repli aérien : une créature qui vole ne provoque pas d'attaque d'opportunité", () => {
  const stat = {
    size: "P", creature_type: "Bête", armor_class: 13, hit_points: 30, hit_dice: "", speed: { walk: { value: 9, unit: "m" } },
    abilities: { str: 18, dex: 11, con: 16, int: 4, wis: 14, cha: 5 }, challenge_rating: 0, proficiency_bonus: 2,
    profile_formulas: { base_level: 2, variants: [{ id: "air", label: "Air", speed: { fly: { value: 18, unit: "m" } }, traits: ["Repli aérien"] }, { id: "terre", label: "Terre", traits: ["Tactique de meute"] }] },
  } as unknown as StatBlockBlockData;
  const traits = [{ name: "Repli aérien" }, { name: "Tactique de meute" }];
  it("la forme air vole et porte le trait", () => {
    expect(varianteDeLEtiquette(stat, "Esprit bestial (air)")).toBe("air");
    expect(volSansOpportunite(stat, traits, "Esprit bestial (air)")).toBe(true);
  });
  it("la forme terre, non", () => {
    expect(volSansOpportunite(stat, traits, "Esprit bestial (terre)")).toBe(false);
  });
});

describe("V4-197 (Convocation de fée) : la Foulée féerique de l'esprit", () => {
  const actions = [
    { name: "Lame féerique", description: "Corps à corps." },
    { name: "Foulée féerique (action Bonus)", description: "Téléportation jusqu'à 9 m vers un espace libre visible, puis selon l'humeur." },
  ];
  it("lue de ses actions, avec l'humeur de sa forme et le DD de son maître", () => {
    expect(fouleeDeLEsprit(actions, "rieuse", 15)).toEqual({ kind: "foulee", nom: "Foulée féerique", cle: "foulee-feerique", portee: 9, humeur: "rieuse", dc: 15 });
    expect(fouleeDeLEsprit(actions, "fuming", 15)?.humeur).toBe("furibonde");
  });
  it("sans humeur connue, la téléportation seule ; sans l'action, rien", () => {
    expect(fouleeDeLEsprit(actions, null, null)?.humeur).toBeNull();
    expect(fouleeDeLEsprit([actions[0]!], "rieuse", 15)).toBeNull();
  });
  it("l'humeur espiègle pose un cube de ténèbres magiques de 3 m, sur son objet", () => {
    expect(zoneDeTenebresDeFoulee()).toEqual({ area: { shape: "cube", size: 3, origin: "point" }, anchor: "spell_object", affects: "all", scene: { darkness: "magical" } });
  });
});
