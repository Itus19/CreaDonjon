import { describe, expect, it } from "vitest";
import { zActionsBlockData, zTraitsBlockData } from "@/src/core/schemas/rule-blocks";
import { opportuniteInterdite } from "./barbare";
import { attaquesDuConvoque } from "./convocation";
import { expireEffects } from "./durableEffects";
import { MARQUE_LETHARGIE } from "./lethargie";
import { beneficiaireDesPvTemporaires, coupsALaTouche, desDEjection, etatsDesCavaliers, figerCavaliers, immuniseALEtat, liesParUneEmpoignade, nomSansMention, passifsDuConvoque, porteeDansLeNoirDesTraits, riposteDuConvoque, soinDuConvoque, traverseLesObjets, zoneSansSurface } from "./pouvoirsDuConvoque";
import { modificateursDesTraits } from "./situation";
import { conditionLabel, vitesseRalentie } from "./weaponMastery";
import { coupsDuMoment, zonesPosees } from "./zones";
import { effectFromRow, effectToRow } from "./durableEffects";

// Une créature inventée : aucune règle recopiée.
const ref = (name: string) => ({ op: "ref" as const, name });
const des = (count: number, faces: number) => ({ op: "dice" as const, count, faces });
const permanent = { conditions: [], modifiers: [], duration: { unit: "permanent" as const }, concentration: false, ends_on: [], token: null };
const zone = (hits: unknown[], extra: object = {}) => ({ area: { shape: "emanation", size: 3, origin: "self" }, anchor: "bearer", affects: "all", hits, ...extra });

const TRAITS = zTraitsBlockData.parse({
  traits: [
    { name: "Peau de braise (forge)", description: "", passive: [{ id: "braise", label: { fr: "Peau de braise" }, ...permanent, zone: zone([{ when: ["touched"], damage: { amount: des(1, 10), damage_type: "fire" } }]) }] },
    {
      name: "Torpeur (roche)",
      description: "",
      passive: [{ id: "torpeur", label: { fr: "Torpeur" }, ...permanent, zone: zone([{ when: ["turn_start"], save: { ability: "wis", dc: ref("spell_save_dc") }, conditions: [MARQUE_LETHARGIE], hold: { until_next_turn_start: true } }], { spare_chosen: true }) }],
    },
    { name: "Éclat final (forge)", description: "", passive: [{ id: "eclat", label: { fr: "Éclat final" }, ...permanent, zone: zone([{ when: ["vanish"], save: { ability: "dex", dc: ref("spell_save_dc"), half_on_success: true }, damage: { amount: { op: "add", args: [des(2, 10), ref("slot.level")] }, damage_type: "fire" } }]) }] },
    { name: "Corps de brume", description: "", passive: [{ id: "brume", label: { fr: "Corps de brume" }, ...permanent, modifiers: [{ target: "move.through_objects", op: "set", value: 1 }] }] },
  ],
}).traits;
const refs = { spell_save_dc: 15, "slot.level": 4, spell_attack_bonus: 7 };
const ESPRIT = "participant:esprit";
const poses = passifsDuConvoque(TRAITS, { bearer: ESPRIT, refs, epargnes: ["mage"], round: 2 });
const effets = poses.map((p) => ({ ...p.effet, ruleKey: p.cle }));

describe("les traits d'une créature convoquée, posés à la convocation (V4-258)", () => {
  it("fige les nombres du lanceur, épargne qui il faut et survit à la base", () => {
    expect(poses).toHaveLength(4);
    expect(poses[1]!.effet.zone).toMatchObject({ spared: ["mage"], hits: [{ save: { dc: 15 }, hold: { until_next_turn_start: true } }] });
    const lu = effectToRow(poses[2]!.effet, poses[2]!.cle);
    const relu = effectFromRow({ id: "x", ...lu } as never, ESPRIT);
    expect(relu?.zone?.hits?.[0]).toMatchObject({ when: ["vanish"], damage: { amount: { op: "add" } } });
    expect(relu?.remainingRounds).toBeNull();
  });

  it("à la touche : le coup se lit sans surface, et le plan ne peint pas ces zones", () => {
    expect(coupsALaTouche(effets, ESPRIT).map((c) => c.zone.label)).toEqual(["Peau de braise"]);
    expect(zoneSansSurface(effets[0]!.zone!)).toBe(true);
    expect(zoneSansSurface(effets[1]!.zone!)).toBe(false);
    expect(zoneSansSurface(effets[2]!.zone!)).toBe(true);
  });

  it("au début du tour et à la chute : qui est dans la surface, sauf la créature et qui est épargné", () => {
    const zones = zonesPosees(effets, () => ({ x: 0, y: 0 }));
    const dus = (id: string, moment: "turn_start" | "vanish", x = 2) => coupsDuMoment({ zones, creature: { id, team: "adversaires", pos: { x, y: 0 } }, moment, campDe: () => "allies", dejaFrappe: () => false }).map((d) => d.zone.label);
    expect(dus("gobelin", "turn_start")).toEqual(["Torpeur"]);
    expect(dus("mage", "turn_start")).toEqual([]);
    expect(dus("gobelin", "vanish")).toEqual(["Éclat final"]);
    expect(dus("mage", "vanish")).toEqual(["Éclat final"]);
    expect(dus(ESPRIT, "vanish", 0)).toEqual([]);
    expect(dus("gobelin", "vanish", 5)).toEqual([]);
  });

  it("traverse les objets, et l'éjection compte 1d10 par tranche de 1,50 m entamée", () => {
    expect(traverseLesObjets(effets)).toBe(true);
    expect(traverseLesObjets(effets.slice(0, 3))).toBe(false);
    expect(desDEjection({ x: 0, y: 0 }, { x: 1.5, y: 0 })).toEqual({ count: 1, faces: 10, bonus: 0 });
    expect(desDEjection({ x: 0, y: 0 }, { x: 2, y: 0 }).count).toBe(2);
  });

  it("lit une empoignade dans les deux sens", () => {
    const prise = [{ bearer: ESPRIT, source: "participant:ogre", conditions: ["grappled"] }];
    expect(liesParUneEmpoignade(prise, ESPRIT)).toEqual(["participant:ogre"]);
    expect(liesParUneEmpoignade(prise, "participant:ogre")).toEqual([ESPRIT]);
  });
});

describe("la léthargie d'une aura (V4-258)", () => {
  it("ôte l'attaque d'opportunité et la moitié de la Vitesse, avec un nom à l'écran", () => {
    expect(opportuniteInterdite([MARQUE_LETHARGIE])).toBe(true);
    expect(vitesseRalentie(9, [MARQUE_LETHARGIE])).toBe(4.5);
    expect(conditionLabel(MARQUE_LETHARGIE)).toContain("Léthargique");
  });

  it("un effet qui se compte sur les tours de son porteur tombe au début de son prochain tour", () => {
    const tenue = { ...poses[3]!.effet, bearer: "g", source: "g", remainingRounds: 1 };
    expect(expireEffects([tenue], { kind: "turn_start", actor: "autre" }).kept).toHaveLength(1);
    expect(expireEffects([tenue], { kind: "turn_start", actor: "g" }).kept).toHaveLength(0);
  });
});

const ACTIONS = zActionsBlockData.parse({
  actions: [
    { name: "Pointe (brume)", description: "corps à corps", damage: [{ dice: des(1, 8), type: "cold" }], play: { cost: "action", riders: [{ kind: "condition", condition: "frightened" }, { kind: "condition", condition: "paralyzed", if_condition: "poisoned" }] } },
    { name: "Élan (forge)", description: "corps à corps", damage: [{ dice: des(1, 8), type: "fire" }], play: { cost: "action", riders: [{ kind: "temp_hp", amount: des(1, 10), within: 3 }, { kind: "teleport", metres: 9 }] } },
    { id: "baume", name: "Baume (1/jour)", description: "", play: { cost: "action", usage: { kind: "per_day", times: 1 }, effects: [{ action: "heal", who: "target", amount: { op: "add", args: [des(2, 8), ref("slot.level")] } }] } },
    { name: "Revanche (argile) (réaction)", description: "", play: { cost: "reaction", riposte: { attack: "Pointe (brume)" }, moves: { speed_fraction: 0.5, toward_enemy: true, no_opportunity: true } } },
  ],
}).actions;

describe("les actions d'une créature convoquée (V4-258)", () => {
  it("la touche porte ses cavaliers, chiffrés au lancer", () => {
    const { attaques } = attaquesDuConvoque(ACTIONS, { armor_class: 10, hit_points: 10, proficiency_bonus: 3, attack_bonus: 7, save_dc: 15, multiattack_count: 2 }, refs);
    expect(attaques.map((a) => a.cavaliers?.map((c) => c.kind))).toEqual([["condition", "condition"], ["temp_hp", "teleport"]]);
  });

  it("un état sous condition ne vient que sur une cible qui porte déjà l'autre", () => {
    const c = figerCavaliers(ACTIONS[0]!.play!.riders, refs);
    expect(etatsDesCavaliers(c, [])).toEqual(["frightened"]);
    expect(etatsDesCavaliers(c, ["poisoned"])).toEqual(["frightened", "paralyzed"]);
    expect(etatsDesCavaliers(c, ["frightened"])).toEqual([]);
  });

  it("les PV temporaires vont à qui ils profitent le plus, à portée de la cible", () => {
    const soi = { id: "e", pv: 40, pvMax: 40, temp: 0, distance: 1.5 };
    const blesse = { id: "a", pv: 5, pvMax: 30, temp: 0, distance: 3 };
    expect(beneficiaireDesPvTemporaires([soi, blesse], "e", 3, 6)?.id).toBe("a");
    expect(beneficiaireDesPvTemporaires([soi, { ...blesse, distance: 4.5 }], "e", 3, 6)?.id).toBe("e");
    expect(beneficiaireDesPvTemporaires([{ ...soi, temp: 8 }], "e", 3, 6)).toBeNull();
  });

  it("le soin d'une fois par jour et la riposte se lisent de leur brique", () => {
    expect(soinDuConvoque(ACTIONS, refs)).toEqual({ nom: "Baume", cle: "convoque:baume", count: 2, faces: 8, bonus: 4, portee: 1.5 });
    expect(soinDuConvoque(ACTIONS, {})).toBeNull();
    expect(riposteDuConvoque(ACTIONS)).toEqual({ nom: "Revanche", attaque: "Pointe (brume)", part: 0.5 });
  });

  it("un trait connu par son nom se lit malgré la mention de sa forme", () => {
    expect(nomSansMention("Revanche (argile) (réaction)")).toBe("Revanche");
    expect(modificateursDesTraits([{ name: "Résistance à la magie (diable)" }])).toHaveLength(1);
  });

});

describe("ce que la créature voit et ce qui ne la touche pas (V4-258)", () => {
  it("la plus longue portée de ses yeux dans les ténèbres ; aucune sans trait", () => {
    expect(porteeDansLeNoirDesTraits(TRAITS)).toBeUndefined();
    const yeux = zTraitsBlockData.parse({ traits: [{ name: "Yeux d'abîme", description: "", passive: [{ id: "yeux", label: { fr: "Yeux d'abîme" }, ...permanent, modifiers: [{ target: "sight.darkness", op: "set", value: 18 }] }] }] }).traits;
    expect(porteeDansLeNoirDesTraits(yeux)).toBe(18);
  });
  it("une immunité se lit en clé, en anglais ou en français", () => {
    expect(immuniseALEtat(["Effrayé"], "frightened")).toBe(true);
    expect(immuniseALEtat(["Poisoned"], "poisoned")).toBe(true);
    expect(immuniseALEtat(["Charmé"], "frightened")).toBe(false);
  });
});
