import { describe, expect, it } from "vitest";
import { applyPatches } from "./patches";
import type { ResolvedFeature } from "./sheet";
import { pasEncoreJoue, VISEE_MOBILE_MARKER } from "./sousClassesRoublard";
import { jetEnSituation, litLaSituation } from "./situation";
import { applyRollOperations, type PendingRoll } from "./rollWindow";
import type { Rng } from "../dice/rng";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import { STEADY_AIM_MARKER } from "./roublard";
import { conditionLabel, expiredMasteryMarkers, vitesseRalentie } from "./weaponMastery";

// V4-197 — les sous-classes du roublard du Manuel. Données inventées : aucune
// règle hors SRD dans le dépôt (specs/ruleset-personnel.md §3.4) ; seules les
// clés de modificateur que le moteur lit y figurent.

const num = (value: number) => ({ op: "num", value }) as const;

describe("retouche de variante : remplacer plutôt qu'ajouter", () => {
  const frappe: ResolvedFeature = {
    key: "frappe",
    label: "Frappe",
    source: "class:rogue",
    modifiers: [],
    activation: {
      activations: [
        {
          id: "frappe",
          label: { fr: "Frappe" },
          cost: { action: "none", resources: [] },
          targets: { kind: "creature" },
          effects: [],
          variants: [
            { id: "poison", label: { fr: "Poison" }, effects: [{ action: "apply_condition", who: "target", key: "poisoned" }] },
            { id: "trip", label: { fr: "Croc" }, effects: [{ action: "apply_condition", who: "target", key: "prone" }] },
          ],
        },
      ],
      durable_effects: [],
    },
  };
  const remplace = (value: unknown): ResolvedFeature => ({
    key: "retouche",
    label: "Retouche",
    source: "class:rogue",
    modifiers: [],
    patches: [{ rule: "frappe", field: "activation.frappe.variants", value: value as Record<string, unknown> }],
  });

  it("une variante de même identifiant est remplacée à sa place, les autres restent", () => {
    const nouvelle = { id: "poison", label: { fr: "Poison" }, effects: [{ action: "deal_damage", who: "target", amount: num(3), damage_type: "poison", ignore_resistance: true }] };
    const r = applyPatches([frappe, remplace({ replace: [nouvelle] })]);
    const variantes = r.find((f) => f.key === "frappe")?.activation?.activations[0]?.variants;
    expect(variantes?.map((v) => v.id)).toEqual(["poison", "trip"]);
    expect(variantes?.[0]?.effects[0]).toMatchObject({ action: "deal_damage", ignore_resistance: true });
  });

  it("une variante absente n'est pas ajoutée par un remplacement", () => {
    const r = applyPatches([frappe, remplace({ replace: [{ id: "autre", label: { fr: "Autre" }, effects: [] }] })]);
    expect(r.find((f) => f.key === "frappe")?.activation?.activations[0]?.variants?.map((v) => v.id)).toEqual(["poison", "trip"]);
  });
});

describe("Assassinat et Coup meurtrier : le premier round", () => {
  it("une créature n'a pas encore joué au round 1 si son tour vient après celui de l'attaquant", () => {
    expect(pasEncoreJoue({ round: 1, rangAttaquant: 0, rangCible: 2 })).toBe(true);
    expect(pasEncoreJoue({ round: 1, rangAttaquant: 2, rangCible: 0 })).toBe(false);
    expect(pasEncoreJoue({ round: 2, rangAttaquant: 0, rangCible: 2 })).toBe(false);
    // Rang inconnu (hors de l'ordre) : on ne sait pas, on ne donne rien.
    expect(pasEncoreJoue({ round: 1, rangAttaquant: 0, rangCible: null })).toBe(false);
  });

  it("l'avantage d'Assassinat : un modificateur en situation, contre une cible qui n'a pas encore joué", () => {
    const mods = [{ target: "attack", op: "advantage" as const, if: { op: "situation" as const, key: "target_not_acted" as const } }];
    expect(litLaSituation(mods, "target_not_acted")).toBe(true);
    expect(litLaSituation(mods, "target_wounded")).toBe(false);
    expect(jetEnSituation(mods, ["attack"], { situations: ["target_not_acted"] }).avantage).toBe("advantage");
    expect(jetEnSituation(mods, ["attack"], { situations: [] }).avantage).toBe("normal");
  });
});

describe("briques génériques du premier round : des dégâts de plus, une sauvegarde de la cible qui les double", () => {
  const des = (...valeurs: number[]): Rng => {
    let i = 0;
    return { nextInt: () => valeurs[i++] ?? 0 };
  };
  const degats = (p: Partial<PendingRoll> = {}): PendingRoll => ({
    kind: "damage", roller: "pj", target: "cible", natural: null, total: 10, critRange: 20, ac: null, dc: null, acBonus: 0, damage: { base: 10, multiplier: 1 }, ...p,
  });
  const ref = (name: string) => ({ op: "ref" as const, name });
  const PLUS = { op: "add_damage" as const, formula: ref("class.level"), first_round: true as const };
  const DOUBLE = { op: "target_save" as const, ability: "con" as const, dc: num(15), factor: 2, first_round: true as const };
  const appliquer = (roll: PendingRoll, rng: Rng) =>
    applyRollOperations(roll, [{ actorId: "pj", operations: [PLUS, DOUBLE], numbers: { "class.level": 5 } }], rng);

  it("au round 1, le niveau de plus, puis la sauvegarde ratée double le tout", () => {
    // d20 = 1 (valeur 0) + 3 = 4 < 15 : ratée.
    expect(appliquer(degats({ firstRound: true, targetSaves: { con: 3 } }), des(0)).roll.total).toBe(30);
  });

  it("au round 1, une sauvegarde réussie garde les dégâts", () => {
    // d20 = 20 (valeur 19) + 3 = 23.
    expect(appliquer(degats({ firstRound: true, targetSaves: { con: 3 } }), des(19)).roll.total).toBe(15);
  });

  it("après le round 1, ou sans le savoir, ni dégâts de plus ni sauvegarde", () => {
    const apres = appliquer(degats({ firstRound: false }), des(0));
    expect(apres.roll.total).toBe(10);
    expect(apres.steps).toEqual([]);
    expect(appliquer(degats(), des(0)).roll.total).toBe(10);
  });

  it("la sauvegarde de la cible ne se dit que d'un jet de dégâts", () => {
    const lu = zActivationBlockData.safeParse({
      activations: [
        { id: "x", label: { fr: "X" }, cost: { action: "none", resources: [] }, targets: { kind: "self" }, effects: [], trigger: { on: "roll", roll: "attack", subject: "self", when: "hit" }, roll_operations: [DOUBLE] },
      ],
      durable_effects: [],
    });
    expect(lu.success).toBe(false);
  });

  it("une retouche ajoute des opérations au jet d'une activation, sans doubler une opération identique", () => {
    const sournoise: ResolvedFeature = {
      key: "sournoise",
      label: "Sournoise",
      source: "class:rogue",
      modifiers: [],
      activation: {
        activations: [
          { id: "sneak", label: { fr: "S" }, cost: { action: "none", resources: [] }, targets: { kind: "self" }, effects: [], variants: null, trigger: { on: "roll", roll: "damage", subject: "self", when: "rolled" }, roll_operations: [{ op: "add_damage", formula: num(1) }] },
        ],
        durable_effects: [],
      },
    };
    const retouche: ResolvedFeature = { key: "r", label: "R", source: "subclass:x", modifiers: [], patches: [{ rule: "sournoise", field: "activation.sneak.roll_operations", value: { append: [PLUS, DOUBLE] } }] };
    const r = applyPatches([sournoise, retouche, retouche]);
    expect(r.find((f) => f.key === "sournoise")?.activation?.activations[0]?.roll_operations?.map((o) => o.op)).toEqual(["add_damage", "add_damage", "target_save"]);
  });
});

describe("Visée mobile : la Visée appliquée sans la Vitesse à 0", () => {
  it("la marque de Visée mobile garde la Vitesse ; elle tombe à la fin du tour de son porteur, comme la Visée", () => {
    expect(vitesseRalentie(9, [STEADY_AIM_MARKER])).toBe(0);
    expect(vitesseRalentie(9, [STEADY_AIM_MARKER, VISEE_MOBILE_MARKER])).toBe(9);
    expect(expiredMasteryMarkers([STEADY_AIM_MARKER, VISEE_MOBILE_MARKER], { startingSource: null, endingSource: "pj", round: 1, bearer: "pj" })).toEqual([STEADY_AIM_MARKER, VISEE_MOBILE_MARKER]);
    expect(expiredMasteryMarkers([VISEE_MOBILE_MARKER], { startingSource: null, endingSource: "autre", round: 1, bearer: "pj" })).toEqual([]);
    expect(conditionLabel(VISEE_MOBILE_MARKER)).toBe("Visée mobile");
  });
});

describe("ce que le jet doit savoir", () => {
  it("le premier round et les sauvegardes de la cible, seulement quand une opération en dépend", async () => {
    const { exigencesDuJet } = await import("./rollWindow");
    const op = (o: Record<string, unknown>) => ({ activation: { roll_operations: [o as never] } });
    expect(exigencesDuJet([op({ op: "add_damage", formula: num(1) })])).toEqual({ premierRound: false, sauvegardesDeLaCible: [], elanMin: null });
    expect(exigencesDuJet([op({ op: "add_damage", formula: num(1), first_round: true }), op({ op: "target_save", ability: "con", dc: num(15), factor: 2 })])).toEqual({ premierRound: true, sauvegardesDeLaCible: ["con"], elanMin: null });
  });
});

describe("Omniprésence : un second Croc-en-jambe", () => {
  it("la fenêtre offre les autres créatures si la règle le permet et que le Croc-en-jambe est permis ; la seconde cible exige le Croc-en-jambe", async () => {
    const { optionsDeFrappe, secondeCibleValide } = await import("./roublard");
    const base = { regles: ["rogue-cunning-strike"], niveau: 13, trousseDEmpoisonneur: false, tailleCible: "medium", table: true };
    const autres = [{ id: "p2", nom: "Gobelin 2" }];
    expect(optionsDeFrappe(base).secondeCible).toBeUndefined();
    const vue = optionsDeFrappe({ ...base, secondesCibles: autres });
    expect(vue.secondeCible).toEqual(autres);
    expect(secondeCibleValide(vue, ["trip"], "p2")).toBe(true);
    expect(secondeCibleValide(vue, ["poison"], "p2")).toBe(false);
    expect(secondeCibleValide(vue, ["trip"], "p9")).toBe(false);
  });
});
