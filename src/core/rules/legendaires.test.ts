import { describe, expect, it } from "vitest";
import {
  creaturesDansLeurAntre,
  lieuEtParents,
  type ProfilLegendaire,
  CLE_BUDGET_LEGENDAIRE,
  CLE_RESISTANCE_LEGENDAIRE,
  actionLegendairePossible,
  attaquesCitees,
  budgetEntame,
  budgetLegendaire,
  budgetRestant,
  choisirActionLegendaire,
  depenserActionLegendaire,
  depenserResistances,
  libelleDeMarqueDeDegats,
  marqueDeDegats,
  marquesDeDegats,
  periodiqueEmpeche,
  regenerationDesTraits,
  regenererAuDebutDuTour,
  rendreLeBudgetLegendaire,
  resistanceLegendaireDesTraits,
  resistancesRestantes,
  profilLegendaire,
  dansSonAntre,
  valeursLegendaires,
  sortDeLegendaire,
  typesSubis,
  type ActionLegendaire,
} from "./legendaires";
import { applyEffects, type TurnActor } from "./turn";
import { resolveEffectList, type EffectNode } from "./triggers";
import { emptyScene } from "./scene";
import { zPeriodicBrick } from "../schemas/rule-blocks/effectVocabulary";

// Textes du SRD 5.2.1 (anglais), tels que l'import les garde.
const POUNCE: ActionLegendaire = { id: "pounce", name: "Pounce", text: "The dragon moves up to half its Speed, and it makes one Rend attack." };
const FIERY_RAYS: ActionLegendaire = {
  id: "fiery-rays",
  name: "Fiery Rays",
  text: "The dragon uses Spellcasting to cast Scorching Ray. The dragon can't take this action again until the start of its next turn.",
};
const DISRUPT_LIFE: ActionLegendaire = {
  id: "disrupt-life",
  name: "Disrupt Life",
  text: "Constitution Saving Throw: DC 20, each creature that isn't an Undead in a 20-foot Emanation originating from the lich. Failure: 31 (9d6) Necrotic damage. Success: Half damage. Failure or Success: The lich can't take this action again until the start of its next turn.",
};
const WING: ActionLegendaire = { id: "wing-attack", name: "Wing Attack (Costs 2 Actions)", text: "…", play: { legendary_cost: 2 } };

const TROLL_REGEN = {
  name: "Regeneration",
  text: "The troll regains 15 Hit Points at the start of each of its turns. If the troll takes Acid or Fire damage, this trait doesn't function on the troll's next turn. The troll dies only if it starts its turn with 0 Hit Points and doesn't regenerate.",
};
const VAMPIRE_2014_REGEN = {
  name: "Regeneration",
  text: "The vampire regains 20 hit points at the start of its turn if it has at least 1 hit point and isn't in sunlight or running water. If the vampire takes radiant damage or damage from holy water, this trait doesn't function at the start of the vampire's next turn.",
};

describe("F3 — le budget d'actions légendaires", () => {
  it("trois par défaut, ce que dit la fiche, ou davantage dans l'antre ; rien sans action légendaire", () => {
    expect(budgetLegendaire({ nbActions: 3 })).toBe(3);
    expect(budgetLegendaire({ nbActions: 3, uses: { count: 3, lair_count: 4 }, dansLAntre: true })).toBe(4);
    expect(budgetLegendaire({ nbActions: 3, uses: { count: 3, lair_count: 4 } })).toBe(3);
    expect(budgetLegendaire({ nbActions: 0 })).toBe(0);
  });

  it("Dragon rouge adulte : trois actions entre les tours des autres, puis le budget revient à son tour", () => {
    let used: Record<string, number> = {};
    for (let i = 0; i < 3; i++) {
      expect(actionLegendairePossible(POUNCE, used, 3)).toBe(true);
      used = depenserActionLegendaire(used, POUNCE);
    }
    expect(budgetRestant(used, 3)).toBe(0);
    expect(actionLegendairePossible(POUNCE, used, 3)).toBe(false);
    used = rendreLeBudgetLegendaire({ ...used, souffle: 1 });
    expect(budgetRestant(used, 3)).toBe(3);
    expect(used).toEqual({ souffle: 1 });
  });

  it("une action « qu'il ne peut plus entreprendre jusqu'au début de son prochain tour » se verrouille", () => {
    let used = depenserActionLegendaire({}, FIERY_RAYS);
    expect(actionLegendairePossible(FIERY_RAYS, used, 3)).toBe(false);
    expect(actionLegendairePossible(POUNCE, used, 3)).toBe(true);
    expect(budgetEntame(used)).toBe(true);
    used = rendreLeBudgetLegendaire(used);
    expect(actionLegendairePossible(FIERY_RAYS, used, 3)).toBe(true);
    expect(budgetEntame(used)).toBe(false);
  });

  it("une action qui coûte deux utilisations ne se paie pas avec une seule", () => {
    expect(actionLegendairePossible(WING, { [CLE_BUDGET_LEGENDAIRE]: 2 }, 3)).toBe(false);
    expect(depenserActionLegendaire({}, WING)[CLE_BUDGET_LEGENDAIRE]).toBe(2);
  });

  it("le PNJ choisit une attaque d'abord, puis une capacité à sauvegarde ; jamais ce que le moteur ne sait pas jouer", () => {
    const jouable = (a: ActionLegendaire) => (a.id === "pounce" ? "attaque" : a.id === "disrupt-life" ? "sauvegarde" : null);
    expect(choisirActionLegendaire([FIERY_RAYS, DISRUPT_LIFE, POUNCE], {}, 3, jouable)).toEqual({ action: POUNCE, genre: "attaque" });
    expect(choisirActionLegendaire([FIERY_RAYS, DISRUPT_LIFE], {}, 3, jouable)).toEqual({ action: DISRUPT_LIFE, genre: "sauvegarde" });
    // La Liche : Disrupt Life verrouillée après usage, rien d'autre de jouable.
    expect(choisirActionLegendaire([FIERY_RAYS, DISRUPT_LIFE], depenserActionLegendaire({}, DISRUPT_LIFE), 3, jouable)).toBeNull();
  });

  it("lit le sort de l'incantation qu'une action légendaire lance, à son niveau", () => {
    const incantation = { sorts: [{ key: "scorching-ray", nom: "Scorching Ray", usages: null, niveauLance: null }, { key: "command", nom: "Command", usages: null, niveauLance: null }] };
    expect(sortDeLegendaire(FIERY_RAYS.text, incantation)?.key).toBe("scorching-ray");
    expect(sortDeLegendaire("The dragon uses Spellcasting to cast Command (level 2 version).", incantation)).toMatchObject({ key: "command", niveauLance: 2 });
    expect(sortDeLegendaire(FIERY_RAYS.text, { sorts: [] })).toBeNull();
    expect(sortDeLegendaire(DISRUPT_LIFE.text, incantation)).toBeNull();
  });

  it("un sort de son incantation vient après l'attaque et la sauvegarde", () => {
    const jouable = (a: ActionLegendaire) => (a.id === "pounce" ? "attaque" : a.id === "fiery-rays" ? "sort" : null);
    expect(choisirActionLegendaire([FIERY_RAYS, POUNCE], {}, 3, jouable)).toEqual({ action: POUNCE, genre: "attaque" });
    expect(choisirActionLegendaire([FIERY_RAYS], {}, 3, jouable)).toEqual({ action: FIERY_RAYS, genre: "sort" });
  });

  it("lit l'attaque qu'une action légendaire cite parmi les actions de la fiche", () => {
    expect(attaquesCitees(POUNCE.text, ["Multiattack", "Rend", "Fire Breath"])).toEqual(["Rend"]);
    expect(attaquesCitees("The vampire moves up to half its Speed, and it makes one Grave Strike attack.", ["Grave Strike", "Bite"])).toEqual(["Grave Strike"]);
    expect(attaquesCitees("Le dragon se déplace à concurrence de la moitié de sa Vitesse et effectue une attaque de Saignée.", ["Saignée"])).toEqual(["Saignée"]);
    expect(attaquesCitees(FIERY_RAYS.text, ["Rend"])).toBeNull();
  });
});

describe("F3 — la Résistance légendaire", () => {
  it("le profil d'une fiche : budget et Résistances par jour ; rien pour une créature ordinaire", () => {
    const traits = [{ name: "Legendary Resistance (3/Day, or 4/Day in Lair)", text: "If the dragon fails a saving throw, it can choose to succeed instead." }];
    expect(profilLegendaire({ nbActions: 3, uses: { count: 3, lair_count: 4 }, traits })).toEqual({ budget: 3, resistance: 3, antre: { budget: 4, resistance: 4 } });
    // Un bloc du wiki sans usages écrits : la Résistance « 4/Day in Lair » dit l'antre, et l'action de plus.
    expect(profilLegendaire({ nbActions: 3, traits })).toEqual({ budget: 3, resistance: 3, antre: { budget: 4, resistance: 4 } });
    expect(profilLegendaire({ nbActions: 3, traits: [{ name: "Legendary Resistance (3/Day)", text: "…" }] })).toEqual({ budget: 3, resistance: 3 });
    expect(profilLegendaire({ nbActions: 0, traits })).toEqual({ budget: 0, resistance: 3, antre: { budget: 0, resistance: 4 } });
    expect(profilLegendaire({ nbActions: 0, traits: [] })).toBeNull();
  });

  it("dans son antre (la marque de sa ligne), les valeurs de l'antre jouent", () => {
    const p = profilLegendaire({ nbActions: 3, uses: { count: 3, lair_count: 4 }, traits })!;
    expect(dansSonAntre(["dans_son_antre"])).toBe(true);
    expect(dansSonAntre(null)).toBe(false);
    expect(valeursLegendaires(p, true)).toEqual({ budget: 4, resistance: 4 });
    expect(valeursLegendaires(p, false)).toEqual({ budget: 3, resistance: 3 });
  });

  const traits = [{ name: "Legendary Resistance (3/Day, or 4/Day in Lair)", text: "If the dragon fails a saving throw, it can choose to succeed instead." }];

  it("se lit dans le trait du Dragon rouge adulte et de la Liche", () => {
    expect(resistanceLegendaireDesTraits(traits)).toEqual({ label: "Legendary Resistance", parJour: 3 });
    expect(resistanceLegendaireDesTraits(traits, true)?.parJour).toBe(4);
    expect(resistanceLegendaireDesTraits([{ name: "Legendary Resistance (4/Day, or 5/Day in Lair)", text: "…" }])?.parJour).toBe(4);
    expect(resistanceLegendaireDesTraits([{ name: "Résistance légendaire (3/jour)", text: "…" }])?.parJour).toBe(3);
    expect(resistanceLegendaireDesTraits([TROLL_REGEN])).toBeNull();
  });

  it("change une sauvegarde ratée en réussite, trois fois par jour", () => {
    const sauvegarde: EffectNode = { action: "saving_throw", who: "dragon", ability: "wis", dc: { op: "num", value: 30 }, on_fail: [{ action: "apply_condition", who: "dragon", key: "charmed" }] };
    const de = { nextInt: () => 0 }; // d20 = 1 : toujours ratée
    let used: Record<string, number> = {};
    const issues: boolean[] = [];
    for (let i = 0; i < 4; i++) {
      const ctx = { actors: { dragon: { conditions: [], features: [], numbers: { "save.wis": 3 }, legendaryResistance: resistancesRestantes(used, 3) } } };
      const out = resolveEffectList([sauvegarde], ctx, { event: "spell_cast", subject: "mage" }, de);
      const jet = out[0]!;
      if (jet.action !== "saving_throw") throw new Error("sauvegarde attendue");
      issues.push(jet.passed);
      if (jet.legendary_resistance) used = depenserResistances(used, 1);
      // Réussie par la Résistance : la branche d'échec (Charmé) ne part pas.
      expect(out.some((e) => e.action === "apply_condition")).toBe(!jet.passed);
    }
    expect(issues).toEqual([true, true, true, false]);
    expect(used[CLE_RESISTANCE_LEGENDAIRE]).toBe(3);
  });

  it("une sauvegarde ratée d'office (Paralysé) peut aussi être changée ; une réussite ne coûte rien", () => {
    const ctx = { actors: { dragon: { conditions: [], features: [], numbers: { "save.dex": 20 }, saveOutcomes: { dex: "fail" as const }, legendaryResistance: 1 } } };
    const st: EffectNode = { action: "saving_throw", who: "dragon", ability: "dex", dc: { op: "num", value: 10 } };
    const [rate] = resolveEffectList([st], ctx, { event: "spell_cast", subject: "x" }, { nextInt: () => 0 });
    expect(rate).toMatchObject({ passed: true, legendary_resistance: true });
    const reussie = resolveEffectList([{ ...st, ability: "con" }], ctx, { event: "spell_cast", subject: "x" }, { nextInt: () => 19 })[0]!;
    expect(reussie).toMatchObject({ passed: true });
    expect("legendary_resistance" in reussie).toBe(false);
  });

  it("deux sauvegardes ratées du même lot n'emploient pas la même Résistance", () => {
    const ctx = { actors: { dragon: { conditions: [], features: [], numbers: {}, legendaryResistance: 1 } } };
    const st: EffectNode = { action: "saving_throw", who: "dragon", ability: "wis", dc: { op: "num", value: 30 } };
    const out = resolveEffectList([st, st], ctx, { event: "spell_cast", subject: "x" }, { nextInt: () => 0 });
    expect(out.map((e) => (e.action === "saving_throw" ? e.passed : null))).toEqual([true, false]);
  });
});

describe("F5 — les dégâts subis depuis son dernier tour", () => {
  const troll = (conditions: string[] = []): TurnActor => ({
    hp: { current: 84, max: 84, temp: 0 },
    conditions,
    resources: {},
    budget: { action: 1, bonus: 1, reaction: 1, movement: 9, free: 1 },
    memoireDesDegats: true,
  });

  it("une créature qui s'en souvient garde le type des dégâts subis, une fois", () => {
    const out = applyEffects({ scene: emptyScene("antre"), actors: { troll: troll() } }, [
      { action: "deal_damage", who: "troll", amount: 10, damage_type: "fire" },
      { action: "deal_damage", who: "troll", amount: 4, damage_type: "fire" },
      { action: "deal_damage", who: "troll", amount: 6, damage_type: "slashing" },
    ]);
    expect(typesSubis(out.state.actors.troll!.conditions)).toEqual(["fire", "slashing"]);
    expect(out.changes.filter((c) => c.kind === "condition" && c.added).map((c) => (c.kind === "condition" ? c.key : ""))).toEqual(["subi:fire", "subi:slashing"]);
  });

  it("rien sans mémoire (un personnage), sans type, ou quand l'immunité annule les dégâts", () => {
    const pj = { ...troll(), memoireDesDegats: undefined };
    const immun = { ...troll(), defenses: { resist: [], vulnerable: [], immune: ["fire"] } };
    const out = applyEffects({ scene: emptyScene("antre"), actors: { pj, immun, t: troll() } }, [
      { action: "deal_damage", who: "pj", amount: 5, damage_type: "fire" },
      { action: "deal_damage", who: "immun", amount: 5, damage_type: "fire" },
      { action: "deal_damage", who: "t", amount: 5 },
    ]);
    expect(out.state.actors.pj!.conditions).toEqual([]);
    expect(out.state.actors.immun!.conditions).toEqual([]);
    expect(out.state.actors.t!.conditions).toEqual([]);
  });

  it("les marques se lisent, se nomment et se retirent", () => {
    const etats = ["prone", marqueDeDegats("Acid")];
    expect(typesSubis(etats)).toEqual(["acid"]);
    expect(marquesDeDegats(etats)).toEqual(["subi:acid"]);
    expect(libelleDeMarqueDeDegats("subi:fire")).toBe("Feu subi");
    expect(libelleDeMarqueDeDegats("prone")).toBeNull();
    expect(periodiqueEmpeche({ unless_damaged_by: ["acid", "fire"] }, ["acid"])).toBe("acid");
    expect(periodiqueEmpeche({ unless_damaged_by: ["acid", "fire"] }, ["cold"])).toBeNull();
    expect(periodiqueEmpeche({}, ["acid"])).toBeNull();
  });
});

describe("D11 + F5 — la Régénération", () => {
  it("se lit dans le trait du Troll, en effet de chaque tour du vocabulaire commun", () => {
    const r = regenerationDesTraits([{ name: "Loathsome Limbs (4/Day)", text: "…" }, TROLL_REGEN])!;
    expect(r.brique).toEqual({ when: "turn_start", kind: "heal", amount: { op: "num", value: 15 }, unless_damaged_by: ["acid", "fire"] });
    expect(zPeriodicBrick.safeParse(r.brique).success).toBe(true);
    expect(r.revientDeZero).toBe(true);
    expect(r.auMoinsUnPv).toBe(false);
  });

  it("se lit dans celui du Vampire (SRD 2014) : radiant, et au moins 1 PV", () => {
    const r = regenerationDesTraits([VAMPIRE_2014_REGEN])!;
    expect(r.brique.unless_damaged_by).toEqual(["radiant"]);
    expect(r.auMoinsUnPv).toBe(true);
    expect(r.revientDeZero).toBe(false);
  });

  it("le Troll régénère au début de son tour, sans dépasser son maximum", () => {
    const r = regenerationDesTraits([TROLL_REGEN])!;
    expect(regenererAuDebutDuTour(r, { qui: "Le troll", pv: 50, pvMax: 84, subis: ["slashing"] })).toMatchObject({ soin: 15, meurt: false });
    expect(regenererAuDebutDuTour(r, { qui: "Le troll", pv: 80, pvMax: 84, subis: [] }).soin).toBe(4);
  });

  it("le Troll ne régénère pas s'il a subi du feu ou de l'acide depuis son dernier tour", () => {
    const r = regenerationDesTraits([TROLL_REGEN])!;
    const d = regenererAuDebutDuTour(r, { qui: "Le troll", pv: 50, pvMax: 84, subis: ["fire"] });
    expect(d).toMatchObject({ soin: 0, meurt: false });
    expect(d.fait).toContain("de feu");
  });

  it("à 0 PV, le Troll se relève en régénérant, ou meurt si le feu l'en empêche", () => {
    const r = regenerationDesTraits([TROLL_REGEN])!;
    expect(regenererAuDebutDuTour(r, { qui: "Le troll", pv: 0, pvMax: 84, subis: ["slashing"] })).toMatchObject({ soin: 15, meurt: false });
    expect(regenererAuDebutDuTour(r, { qui: "Le troll", pv: 0, pvMax: 84, subis: ["acid"] })).toMatchObject({ soin: 0, meurt: true });
  });

  it("le Vampire à 0 PV ne régénère pas", () => {
    const r = regenerationDesTraits([VAMPIRE_2014_REGEN])!;
    expect(regenererAuDebutDuTour(r, { qui: "Le vampire", pv: 0, pvMax: 144, subis: [] })).toMatchObject({ soin: 0, meurt: false });
  });
});

describe("creaturesDansLeurAntre", () => {
  const antre = { budget: 3, resistance: 3, antre: { budget: 4, resistance: 4 } };
  it("garde la créature à antre liée au lieu du combat", () => {
    const profils = new Map<string, ProfilLegendaire | null>([["dragon", antre], ["liche", { budget: 3, resistance: 3 }], ["garde", null]]);
    const liens = [
      { source: "dragon", target: "grotte" },
      { source: "liche", target: "grotte" },
      { source: "garde", target: "grotte" },
    ];
    expect(creaturesDansLeurAntre({ profils, liens, lieuIds: ["grotte"] })).toEqual(["dragon"]);
  });
  it("hors de son lieu, ou sans lieu, personne", () => {
    const profils = new Map([["dragon", antre]]);
    expect(creaturesDansLeurAntre({ profils, liens: [{ source: "dragon", target: "ailleurs" }], lieuIds: ["grotte"] })).toEqual([]);
    expect(creaturesDansLeurAntre({ profils, liens: [{ source: "dragon", target: "grotte" }], lieuIds: [] })).toEqual([]);
  });
  it("liée à un lieu parent (le donjon dont la salle fait partie) : dans son antre", () => {
    const profils = new Map<string, ProfilLegendaire | null>([["dragon", antre]]);
    const lieux = lieuEtParents("salle", new Map([["salle", "donjon"], ["donjon", "montagne"], ["montagne", "salle"]]));
    expect(lieux).toEqual(["salle", "donjon", "montagne"]);
    expect(creaturesDansLeurAntre({ profils, liens: [{ source: "dragon", target: "donjon" }], lieuIds: lieux })).toEqual(["dragon"]);
  });
});
