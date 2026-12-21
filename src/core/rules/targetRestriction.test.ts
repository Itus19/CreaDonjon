import { describe, expect, it } from "vitest";
import { creatureTypeOf, exclueParSesEtats, filtreDeCible, isValidTarget, type TargetProfile } from "./targetRestriction";
import { zEffectV1 as zEffectData } from "./spellForm";

/** V3.1-110 (ADR 0044) — qui un effet peut viser, avant toute demande de sauvegarde. */
const charmPerson = { id: "e1", target: { creature_types: ["humanoid"], immune_conditions_block: ["charmed"] } };
const healing = { id: "e1", target: { exclude_creature_types: ["undead", "construct"] } };

const humanoid: TargetProfile = { creatureType: "humanoid", conditionImmunities: [] };
const zombie: TargetProfile = { creatureType: "undead", conditionImmunities: ["poisoned"] };
const elfImmune: TargetProfile = { creatureType: "humanoid", conditionImmunities: ["charmed"] };

describe("isValidTarget", () => {
  it("Charme-personne sur un humanoïde : accepté", () => {
    expect(isValidTarget(charmPerson, humanoid)).toEqual({ ok: true });
  });

  it("Charme-personne sur un mort-vivant : refusé, et dit pourquoi", () => {
    expect(isValidTarget(charmPerson, zombie)).toEqual({ ok: false, reason: "creature_type_not_allowed", detail: "undead" });
  });

  it("Charme-personne sur un humanoïde immunisé à Charmé : refusé", () => {
    expect(isValidTarget(charmPerson, elfImmune)).toEqual({ ok: false, reason: "condition_immunity", detail: "charmed" });
  });

  it("un type exclu : refusé (soins 2014 sur un mort-vivant)", () => {
    expect(isValidTarget(healing, zombie)).toEqual({ ok: false, reason: "creature_type_excluded", detail: "undead" });
    expect(isValidTarget(healing, humanoid)).toEqual({ ok: true });
  });

  it("sans restriction, toute cible est valide", () => {
    const bare: { id: string; target?: undefined } = { id: "e1" };
    expect(isValidTarget(bare, zombie)).toEqual({ ok: true });
  });

  it("type de créature inconnu (saisie libre) : on ne refuse pas sans savoir, sauf immunité connue", () => {
    expect(isValidTarget(charmPerson, { creatureType: null, conditionImmunities: [] })).toEqual({ ok: true });
    expect(isValidTarget(charmPerson, { creatureType: null, conditionImmunities: ["Charmed"] })).toEqual({
      ok: false,
      reason: "condition_immunity",
      detail: "charmed",
    });
  });
});

/** V4-195 (Motif hypnotique) — « si elle voit le motif » : qui porte un état exclu (Aveuglé) n'est pas pris. */
describe("exclude_conditions", () => {
  const motif = { exclude_conditions: ["blinded"] };
  it("une créature aveuglée est refusée, et dit pourquoi", () => {
    expect(filtreDeCible(motif, { creatureType: "humanoid", conditionImmunities: [], conditions: ["Aveuglé"] })).toEqual({ ok: false, reason: "condition_excluded", detail: "blinded" });
  });
  it("sans l'état, ou des états inconnus : acceptée", () => {
    expect(filtreDeCible(motif, { creatureType: "humanoid", conditionImmunities: [], conditions: ["prone"] })).toEqual({ ok: true });
    expect(filtreDeCible(motif, { creatureType: null, conditionImmunities: [] })).toEqual({ ok: true });
  });
  it("exclueParSesEtats lit le filtre seul, sans profil", () => {
    expect(exclueParSesEtats(motif, ["blinded"])).toBe(true);
    expect(exclueParSesEtats(motif, ["charmed"])).toBe(false);
    expect(exclueParSesEtats(null, ["blinded"])).toBe(false);
    expect(exclueParSesEtats({ creature_types: ["beast"] }, ["blinded"])).toBe(false);
  });
});

describe("creatureTypeOf", () => {
  it("le premier mot, en minuscules, sans sous-type", () => {
    expect(creatureTypeOf("Humanoid (goblinoid)")).toBe("humanoid");
    expect(creatureTypeOf("undead")).toBe("undead");
    expect(creatureTypeOf("  Swarm of Tiny beasts ")).toBe("swarm");
    expect(creatureTypeOf("")).toBeNull();
  });
});

describe("zEffectData.target", () => {
  it("accepte une restriction complète et refuse un type vide", () => {
    expect(zEffectData.safeParse(charmPerson).success).toBe(true);
    expect(zEffectData.safeParse({ id: "e1", target: { creature_types: [""] } }).success).toBe(false);
  });
});
