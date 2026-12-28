import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Rng } from "../dice/rng";
import { zActivationBlockData, type ActivationBlockData } from "../schemas/rule-blocks/playable";
import { zDurableEffect } from "../schemas/rule-blocks/effectVocabulary";
import { planActivation } from "./activation";
import { effectFromRow, effectToRow, type ActiveDurableEffect } from "./durableEffects";
import { canSee, type Perceiver, type PerceptionWorld } from "./perception";
import type { TriggerContext } from "./triggers";
import {
  cleDeZone,
  coupsALEntree,
  coupsDeLaZoneQuiArrive,
  coupsDuMoment,
  coutDuPas,
  facteurDesZonesEn,
  etatsQuiTombentALaFin,
  etatsQuiTombentEnSortant,
  lancerPeriodique,
  effetDuPeriodique,
  liberationsPossibles,
  periodiquesDuMoment,
  resoudreCoup,
  sceneEn,
  zonesPosees,
  type ZonePosee,
} from "./zones";
import type { Point } from "./geometry";

/**
 * V4-108 — les zones qui durent (D5, D6) et l'effet de chaque tour (D11), sur
 * des sorts du SRD : Esprits gardiens (zone qui suit le lanceur et frappe),
 * Toile d'araignée (zone posée qui entrave et ralentit), Ténèbres (zone posée
 * qui aveugle même la vision dans le noir).
 */

const PLAYABLE = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, { activation?: unknown }>;
const bloc = (cle: string): ActivationBlockData => zActivationBlockData.parse(PLAYABLE[cle]?.activation);

function des(...faces: number[]): Rng {
  let i = 0;
  return {
    nextInt(max: number) {
      if (i >= faces.length) throw new Error("plus de dé prévu dans le test");
      const face = faces[i++]!;
      if (face < 1 || face > max) throw new Error(`face ${face} hors du dé ${max}`);
      return face - 1;
    },
  };
}

const CLERC = "clerc";
const nombres = { level: 5, proficiency: 3, spell_save_dc: 15, spell_attack_bonus: 7 };
const ctx: TriggerContext = { actors: { [CLERC]: { conditions: [], features: [], numbers: nombres } } };
const base = { actorId: CLERC, resources: [], used: {}, budget: null, currentTurn: CLERC, round: 1, locale: "fr" };

function lancer(cle: string, slotLevel: number, extra: { spared?: string[]; variantId?: string } = {}): ActiveDurableEffect[] {
  const r = planActivation({ ...base, block: bloc(cle), activationId: cle, targetIds: [CLERC], ctx, slotLevel, rng: des(), ...extra });
  if (!r.ok) throw new Error(`${r.reason} ${"detail" in r ? r.detail : ""}`);
  return r.plan.applied;
}

const camps: Record<string, string> = { clerc: "pj", ami: "pj", gobelin: "pnj", ogre: "pnj" };
const campDe = (id: string) => camps[id] ?? null;
const jamais = () => false;

function posees(effets: readonly ActiveDurableEffect[], places: Record<string, Point>, objet: Point | null = null): ZonePosee[] {
  return zonesPosees(effets, (e) => (e.zone.anchor === "bearer" ? (places[e.bearer] ?? null) : objet));
}

describe("V4-108 — les données se lisent", () => {
  it("Esprits gardiens, Toile d'araignée et Ténèbres portent leur zone", () => {
    for (const cle of ["spirit-guardians", "web", "darkness"]) {
      const b = bloc(cle);
      expect(b.durable_effects?.[0]?.zone).toBeDefined();
    }
  });

  it("une zone en cône est refusée ; une zone qui ne fait rien aussi", () => {
    const base = { id: "z", label: { fr: "Z" }, conditions: [], modifiers: [], duration: { unit: "minute", amount: 1 }, concentration: false, ends_on: [], token: null };
    expect(zDurableEffect.safeParse({ ...base, zone: { area: { shape: "cone", size: 9, origin: "self" }, anchor: "bearer", affects: "all", scene: { silence: true } } }).success).toBe(false);
    expect(zDurableEffect.safeParse({ ...base, zone: { area: { shape: "sphere", size: 6, origin: "point" }, anchor: "spell_object", affects: "all" } }).success).toBe(false);
    expect(zDurableEffect.safeParse({ ...base, zone: { area: { shape: "sphere", size: 6, origin: "point" }, anchor: "spell_object", affects: "all", scene: { silence: true } } }).success).toBe(true);
  });
});

describe("V4-108 — Esprits gardiens : la zone suit le lanceur et frappe", () => {
  const effets = lancer("spirit-guardians", 4);
  const esprits = effets[0]!;

  it("la zone se fige à la pose : le DD du clerc, les dés de l'emplacement", () => {
    expect(esprits.zone?.hits?.[0]?.save).toEqual({ ability: "wis", dc: 15, half_on_success: true });
    expect(esprits.zone?.hits?.[0]?.damage?.amount).toEqual({ op: "dice", count: { op: "num", value: 4 }, faces: 8 });
    // Rangée puis relue telle quelle.
    const row = effectToRow(esprits, "spirit-guardians");
    const relu = effectFromRow({ id: "row-1", ...row }, CLERC);
    expect(relu?.zone).toEqual(esprits.zone);
  });

  it("frappe un ennemi qui entre, une fois par tour ; épargne les alliés et le lanceur", () => {
    const zones = posees(effets, { clerc: { x: 0, y: 0 } });
    const entree = coupsALEntree({ zones, creature: { id: "gobelin", team: "pnj" }, avant: { x: 9, y: 0 }, apres: { x: 3, y: 0 }, campDe, dejaFrappe: jamais });
    expect(entree).toHaveLength(1);
    expect(entree[0]!.cle).toBe(cleDeZone(esprits.instanceId, "gobelin"));
    // Déjà frappé ce tour : rien.
    expect(coupsALEntree({ zones, creature: { id: "gobelin", team: "pnj" }, avant: { x: 9, y: 0 }, apres: { x: 3, y: 0 }, campDe, dejaFrappe: () => true })).toHaveLength(0);
    // Un allié, le lanceur : rien.
    expect(coupsALEntree({ zones, creature: { id: "ami", team: "pj" }, avant: { x: 9, y: 0 }, apres: { x: 3, y: 0 }, campDe, dejaFrappe: jamais })).toHaveLength(0);
    // Déjà dedans au départ : ce n'est pas une entrée.
    expect(coupsALEntree({ zones, creature: { id: "gobelin", team: "pnj" }, avant: { x: 4, y: 0 }, apres: { x: 2, y: 0 }, campDe, dejaFrappe: jamais })).toHaveLength(0);
    // Traverser la zone sans s'y arrêter compte aussi.
    expect(coupsALEntree({ zones, creature: { id: "gobelin", team: "pnj" }, avant: { x: -9, y: 1 }, apres: { x: 9, y: 1 }, campDe, dejaFrappe: jamais })).toHaveLength(1);
  });

  it("frappe à la fin du tour de qui est dedans, pas au début", () => {
    const zones = posees(effets, { clerc: { x: 0, y: 0 } });
    expect(coupsDuMoment({ zones, creature: { id: "ogre", team: "pnj", pos: { x: 3, y: 3 } }, moment: "turn_end", campDe, dejaFrappe: jamais })).toHaveLength(1);
    expect(coupsDuMoment({ zones, creature: { id: "ogre", team: "pnj", pos: { x: 3, y: 3 } }, moment: "turn_start", campDe, dejaFrappe: jamais })).toHaveLength(0);
    expect(coupsDuMoment({ zones, creature: { id: "ogre", team: "pnj", pos: { x: 6, y: 0 } }, moment: "turn_end", campDe, dejaFrappe: jamais })).toHaveLength(0);
  });

  it("le lanceur avance : la zone le suit et arrive sur l'ogre", () => {
    const [zone] = posees(effets, { clerc: { x: 3, y: 0 } });
    const coups = coupsDeLaZoneQuiArrive({ zone: zone!, centreAvant: { x: -3, y: 0 }, creatures: [{ id: "ogre", team: "pnj", pos: { x: 6, y: 0 } }], campDe, dejaFrappe: jamais });
    expect(coups).toHaveLength(1);
  });

  it("échec : 4d8 radiants ; réussite : la moitié, arrondie à l'inférieur", () => {
    const coup = esprits.zone!.hits![0]!;
    expect(resoudreCoup(coup, 10, des(8, 7, 1, 3))).toEqual({ sauvegarde: 10, reussie: false, degats: { amount: 19, damage_type: "radiant" }, conditions: [] });
    expect(resoudreCoup(coup, 15, des(8, 7, 1, 3))).toEqual({ sauvegarde: 15, reussie: true, degats: { amount: 9, damage_type: "radiant" }, conditions: [] });
  });

  it("la zone ralentit : un pas dedans coûte double", () => {
    const zones = posees(effets, { clerc: { x: 0, y: 0 } });
    expect(coutDuPas(zones, { x: 9, y: 0 }, { x: 6, y: 0 })).toBe(3);
    expect(coutDuPas(zones, { x: 3, y: 0 }, { x: 0, y: 3 })).toBeCloseTo(2 * Math.hypot(3, 3), 1);
    // 3 m dehors (7,5 → 4,5), puis 1,5 m dedans compté double.
    expect(coutDuPas(zones, { x: 7.5, y: 0 }, { x: 3, y: 0 })).toBeCloseTo(3 + 3, 1);
  });

  it("V4-195 : la Vitesse réduite de moitié s'ajoute au terrain difficile (un pas dedans y coûte quatre)", () => {
    const zones = posees(effets, { clerc: { x: 0, y: 0 } });
    expect(zones[0]!.zone.scene?.half_speed).toBe(true);
    expect(coutDuPas(zones, { x: 3, y: 0 }, { x: 0, y: 0 }, () => true)).toBeCloseTo(12, 1);
    expect(facteurDesZonesEn(zones, { x: 1, y: 0 })).toBe(2);
  });

  it("sans jeton posé, la zone n'est nulle part", () => {
    expect(posees(effets, {})).toEqual([]);
  });
});

describe("V4-108 — Esprits gardiens : les créatures épargnées et la variante nécrotique", () => {
  it("les créatures désignées au lancement sont épargnées ; toutes les autres sont frappées, alliées comprises", () => {
    const effets = lancer("spirit-guardians", 3, { spared: ["ami", "ogre"] });
    expect(effets[0]!.zone?.spared).toEqual(["ami", "ogre"]);
    const zones = posees(effets, { clerc: { x: 0, y: 0 } });
    const entre = (id: string, team: string) => coupsALEntree({ zones, creature: { id, team }, avant: { x: 9, y: 0 }, apres: { x: 3, y: 0 }, campDe, dejaFrappe: jamais }).length;
    expect(entre("gobelin", "pnj")).toBe(1);
    expect(entre("ogre", "pnj")).toBe(0);
    expect(entre("ami", "pj")).toBe(0);
    // Une alliée que le lanceur n'a pas désignée : frappée (« désignez les créatures épargnées »).
    camps.barde = "pj";
    expect(entre("barde", "pj")).toBe(1);
    // Le lanceur reste hors d'atteinte.
    expect(entre("clerc", "pj")).toBe(0);
    // Rangée puis relue.
    const relu = effectFromRow({ id: "row-2", ...effectToRow(effets[0]!, "spirit-guardians") }, CLERC);
    expect(relu?.zone?.spared).toEqual(["ami", "ogre"]);
  });

  it("une zone sans désignation possible ignore la liste", () => {
    const effets = lancer("web", 2, { spared: ["ami"] });
    expect(effets[0]!.zone?.spared).toBeUndefined();
  });

  it("la variante nécrotique pose les mêmes esprits, aux dégâts nécrotiques", () => {
    const [nec] = lancer("spirit-guardians", 3, { variantId: "necrotic" });
    expect(nec!.zone?.hits?.[0]?.damage?.damage_type).toBe("necrotic");
    const [rad] = lancer("spirit-guardians", 3, { variantId: "radiant" });
    expect(rad!.zone?.hits?.[0]?.damage?.damage_type).toBe("radiant");
  });
});

describe("V4-108 — Toile d'araignée : zone posée qui entrave", () => {
  const effets = lancer("web", 2);
  const toile = effets[0]!;

  it("entrave sur une sauvegarde ratée, au début du tour ou à l'entrée ; le lanceur aussi", () => {
    const zones = posees(effets, {}, { x: 10, y: 10 });
    expect(coupsDuMoment({ zones, creature: { id: "clerc", team: "pj", pos: { x: 11, y: 11 } }, moment: "turn_start", campDe, dejaFrappe: jamais })).toHaveLength(1);
    const [coup] = coupsALEntree({ zones, creature: { id: "ami", team: "pj" }, avant: { x: 20, y: 10 }, apres: { x: 12, y: 10 }, campDe, dejaFrappe: jamais });
    expect(resoudreCoup(coup!.coup, 9, des())).toEqual({ sauvegarde: 9, reussie: false, degats: null, conditions: ["restrained"] });
    expect(resoudreCoup(coup!.coup, 15, des())).toEqual({ sauvegarde: 15, reussie: true, degats: null, conditions: [] });
  });

  it("la toile posée sur des créatures ne les prend qu'au début de leur tour (la pose n'est pas une entrée)", () => {
    const [zone] = posees(effets, {}, { x: 0, y: 0 });
    expect(coupsDeLaZoneQuiArrive({ zone: zone!, centreAvant: null, creatures: [{ id: "gobelin", team: "pnj", pos: { x: 2, y: -2 } }], campDe, dejaFrappe: jamais })).toEqual([]);
    const debut = coupsDuMoment({ zones: [zone!], creature: { id: "gobelin", team: "pnj", pos: { x: 2, y: -2 } }, moment: "turn_start", campDe, dejaFrappe: jamais });
    expect(debut.map((c) => c.cle)).toEqual([cleDeZone(toile.instanceId, "gobelin")]);
    expect(coupsDuMoment({ zones: [zone!], creature: { id: "ogre", team: "pnj", pos: { x: 4, y: 0 } }, moment: "turn_start", campDe, dejaFrappe: jamais })).toEqual([]);
  });

  it("sortir de la toile retire Entravé ; y rester, non", () => {
    const zones = posees(effets, {}, { x: 0, y: 0 });
    expect(etatsQuiTombentEnSortant({ zones, avant: { x: 1, y: 0 }, apres: { x: 6, y: 0 } })).toEqual(["restrained"]);
    expect(etatsQuiTombentEnSortant({ zones, avant: { x: 1, y: 0 }, apres: { x: 2, y: 0 } })).toEqual([]);
    expect(etatsQuiTombentEnSortant({ zones, avant: { x: 8, y: 0 }, apres: { x: 9, y: 0 } })).toEqual([]);
  });

  it("se libérer de la toile : Force (Athlétisme) contre le DD du lanceur, seulement entravé et dedans", () => {
    const zones = posees(effets, {}, { x: 0, y: 0 });
    expect(liberationsPossibles(zones, { pos: { x: 1, y: 0 }, conditions: ["restrained"] })).toEqual([
      { zoneId: toile.instanceId, label: toile.label, ability: "str", skill: "athletics", dc: 15, conditions: ["restrained"] },
    ]);
    expect(liberationsPossibles(zones, { pos: { x: 1, y: 0 }, conditions: [] })).toEqual([]);
    expect(liberationsPossibles(zones, { pos: { x: 9, y: 0 }, conditions: ["restrained"] })).toEqual([]);
  });

  it("la toile disparaît : Entravé tombe chez qui est dedans", () => {
    const [zone] = posees(effets, {}, { x: 0, y: 0 });
    const fin = etatsQuiTombentALaFin(zone!, [
      { id: "gobelin", pos: { x: 1, y: 1 } },
      { id: "ogre", pos: { x: 8, y: 0 } },
      { id: "ami", pos: null },
    ]);
    expect([...fin]).toEqual([["gobelin", ["restrained"]]]);
    // Les Esprits gardiens ne tiennent aucun état : rien ne tombe.
    const [esprits] = posees(lancer("spirit-guardians", 3), { clerc: { x: 0, y: 0 } });
    expect(etatsQuiTombentALaFin(esprits!, [{ id: "gobelin", pos: { x: 1, y: 1 } }]).size).toBe(0);
  });

  it("terrain difficile et visibilité réduite ; un cube a des coins", () => {
    const zones = posees(effets, {}, { x: 0, y: 0 });
    expect(sceneEn(zones, { x: 2.9, y: 2.9 })).toEqual({ obscured: "light", darkness: null, difficultTerrain: true, silence: false, sunlight: false });
    expect(sceneEn(zones, { x: 3.5, y: 0 })).toEqual({ obscured: null, darkness: null, difficultTerrain: false, silence: false, sunlight: false });
  });
});

describe("V4-108 — Ténèbres : la vue", () => {
  const effets = lancer("darkness", 2);
  const zones = posees(effets, {}, { x: 0, y: 0 });
  const monde: PerceptionWorld = { ambient: "bright", sources: [], planned: true, zones };
  const vue = (id: string, pos: Point, senses: Perceiver["senses"] = {}): Perceiver => ({ id, pos, conditions: [], senses });

  it("dedans, ni les yeux ni la vision dans le noir ne voient ; la vision véritable, si", () => {
    const cible = vue("gobelin", { x: 1, y: 0 });
    expect(canSee(vue("clerc", { x: 9, y: 0 }), cible, monde)).toBe("unseen");
    expect(canSee(vue("clerc", { x: 9, y: 0 }, { darkvision: 18 }), cible, monde)).toBe("unseen");
    expect(canSee(vue("clerc", { x: 9, y: 0 }, { truesight: 18 }), cible, monde)).toBe("clear");
    expect(canSee(vue("clerc", { x: 9, y: 0 }, { blindsight: 9 }), cible, monde)).toBe("clear");
    // V4-110 : la Vision du diable perce les ténèbres « magiques ou non ».
    expect(canSee({ ...vue("occultiste", { x: 9, y: 0 }, { darkvision: 18 }), seesInDarkness: 36 }, cible, monde)).toBe("clear");
  });

  it("derrière les ténèbres non plus ; à côté, on voit", () => {
    expect(canSee(vue("clerc", { x: -9, y: 0 }), vue("ogre", { x: 9, y: 0 }), monde)).toBe("unseen");
    expect(canSee(vue("clerc", { x: -9, y: 9 }), vue("ogre", { x: 9, y: 9 }), monde)).toBe("clear");
  });

  it("le brouillard léger de la toile voile seulement", () => {
    const toile = posees(lancer("web", 2), {}, { x: 0, y: 0 });
    const m: PerceptionWorld = { ambient: "bright", sources: [], planned: true, zones: toile };
    expect(canSee(vue("clerc", { x: 9, y: 0 }), vue("gobelin", { x: 1, y: 0 }), m)).toBe("obscured");
  });

  it("sans plan, les zones ne se mesurent pas", () => {
    expect(canSee(vue("clerc", { x: 9, y: 0 }), vue("gobelin", { x: 1, y: 0 }), { ...monde, planned: false })).toBe("clear");
  });
});

describe("V4-108 — l'effet de chaque tour (D11)", () => {
  const brulure = zActivationBlockData.parse({
    activations: [{ id: "feu", label: { fr: "Feu" }, cost: { action: "action", resources: [] }, targets: { kind: "self" }, effects: [{ action: "apply_effect", who: "self", effect: "brule" }], variants: null }],
    durable_effects: [
      {
        id: "brule",
        label: { fr: "En flammes" },
        conditions: [],
        modifiers: [],
        duration: { unit: "minute", amount: 1 },
        concentration: false,
        ends_on: [],
        token: null,
        periodic: [
          { when: "turn_start", kind: "damage", amount: { op: "dice", count: 1, faces: 4 }, damage_type: "fire" },
          { when: "turn_end", kind: "heal", amount: { op: "ref", name: "proficiency" } },
        ],
      },
    ],
  });

  it("se fige à la pose, se déclenche au bon moment du porteur", () => {
    const r = planActivation({ ...base, block: brulure, activationId: "feu", targetIds: [CLERC], ctx, rng: des() });
    if (!r.ok) throw new Error(r.reason);
    const effets = r.plan.applied;
    const debut = periodiquesDuMoment(effets, CLERC, "turn_start");
    expect(debut).toHaveLength(1);
    expect(lancerPeriodique(debut[0]!.effet, des(3))).toBe(3);
    const fin = periodiquesDuMoment(effets, CLERC, "turn_end");
    expect(fin[0]!.effet).toEqual({ when: "turn_end", kind: "heal", amount: { op: "num", value: 3 } });
    expect(periodiquesDuMoment(effets, "autre", "turn_start")).toEqual([]);
    const relu = effectFromRow({ id: "row-2", ...effectToRow(effets[0]!, "feu") }, CLERC);
    expect(relu?.periodic).toEqual(effets[0]!.periodic);
  });
});

describe("V4-192 — l'effet de chaque tour : des points de vie temporaires, et ce qu'il fait au porteur", () => {
  it("des PV temporaires figés avec les nombres du lanceur (Héroïsme : le modificateur d'incantation)", () => {
    const heroisme = zActivationBlockData.parse({
      activations: [{ id: "h", label: { fr: "Héroïsme" }, cost: { action: "magic", resources: [] }, targets: { kind: "creature" }, effects: [{ action: "apply_effect", who: "target", effect: "heroism" }], variants: null }],
      durable_effects: [
        {
          id: "heroism",
          label: { fr: "Héroïsme" },
          conditions: [],
          modifiers: [],
          duration: { unit: "minute", amount: 1 },
          concentration: true,
          ends_on: [],
          token: null,
          periodic: [{ when: "turn_start", kind: "temp_hp", amount: { op: "ref", name: "proficiency" } }],
        },
      ],
    });
    const r = planActivation({ ...base, block: heroisme, activationId: "h", targetIds: [CLERC], ctx, rng: des() });
    if (!r.ok) throw new Error(r.reason);
    const [du] = periodiquesDuMoment(r.plan.applied, CLERC, "turn_start");
    expect(du!.effet).toEqual({ when: "turn_start", kind: "temp_hp", amount: { op: "num", value: 3 } });
    expect(effetDuPeriodique(du!, "participant:x", des())).toEqual({ effet: { action: "temp_hp", who: "participant:x", amount: 3 }, montant: 3, phrase: "reçoit 3 PV temporaires" });
  });

  it("des dégâts typés et des soins se disent aussi", () => {
    const degats = { instanceId: "i", label: "Châtiment", effet: { when: "turn_start" as const, kind: "damage" as const, amount: { op: "dice" as const, count: 1, faces: 6 }, damage_type: "fire" } };
    expect(effetDuPeriodique(degats, "p", des(4))).toEqual({ effet: { action: "deal_damage", who: "p", amount: 4, damage_type: "fire" }, montant: 4, phrase: "4 dégâts (fire)" });
    const soin = { instanceId: "i", label: "Soin", effet: { when: "turn_end" as const, kind: "heal" as const, amount: { op: "num" as const, value: 2 } } };
    expect(effetDuPeriodique(soin, "p", des()).phrase).toBe("regagne 2 PV");
  });
});
