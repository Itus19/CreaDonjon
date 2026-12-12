import { describe, expect, it } from "vitest";
import type { Rng } from "../dice/rng";
import { issueDeSauvegardeRefaite, moyenneSauvegarde, npcSaveActionFromAction, resoudreSauvegardePnj } from "./actionsDeSauvegarde";
import { desEnregistres, desRejoues, effetDAttaque, npcAttackFromAction, resoudreAttaquePnj } from "./npcRolls";

/**
 * V4-104 — les actions d'une créature du SRD 5.2.1, lues dans leur texte et
 * jouées par la charge d'effets commune : ce que la touche fait en plus des
 * dégâts, et les actions à sauvegarde (souffles, toiles) que bornent ses usages.
 */

function faces(...valeurs: number[]): Rng {
  let i = 0;
  return {
    nextInt(max: number) {
      if (i >= valeurs.length) throw new Error("plus de dé prévu dans le test");
      const v = valeurs[i++]!;
      if (v < 1 || v > max) throw new Error(`face ${v} hors du dé ${max}`);
      return v - 1;
    },
  };
}

const SERRES_DU_ROC = { name: "Talons", text: "Melee Attack Roll: +13, reach 5 ft. Hit: 23 (4d6 + 9) Slashing damage. The target has the Grappled condition (escape DC 19)." };
const MORSURE_DU_LOUP = { name: "Bite", text: "Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Piercing damage. If the target is a Medium or smaller creature, it has the Prone condition." };
const MORSURE_DU_CHIEN = {
  name: "Bite",
  text: "Melee Attack Roll: +4, reach 5 ft. Hit: 4 (1d4 + 2) Piercing damage. Constitution Saving Throw: DC 12. Failure: The target has the Poisoned condition.",
};

describe("V4-104 — ce que la touche d'un PNJ fait en plus des dégâts", () => {
  it("Roc, Serres : la touche pose Agrippé", () => {
    const serres = npcAttackFromAction(SERRES_DU_ROC)!;
    expect(serres.onHit).toEqual([{ action: "apply_condition", who: "target", key: "grappled" }]);
    // d20 = 10 (23 contre CA 15), 4d6 = 1 + 2 + 3 + 4, + 9.
    const r = resoudreAttaquePnj(serres, 15, faces(10, 1, 2, 3, 4));
    expect(r).toMatchObject({ touche: true, degats: 19, etats: ["grappled"] });
  });

  it("Loup, Morsure : « si la cible est de taille M ou moins » attend le filtre de cible (V4-107), rien n'est posé", () => {
    const morsure = npcAttackFromAction(MORSURE_DU_LOUP)!;
    expect(morsure.onHit).toBeUndefined();
    expect(resoudreAttaquePnj(morsure, 12, faces(10, 3)).etats).toEqual([]);
  });

  it("une sauvegarde simple à la touche se joue avec le bonus de la cible", () => {
    const morsure = npcAttackFromAction(MORSURE_DU_CHIEN)!;
    expect(effetDAttaque(morsure)).toMatchObject({ action: "attack", reach: "melee", on_hit: [{ action: "deal_damage" }, { action: "saving_throw", ability: "con" }] });
    // d20 = 15 (touché), 1d4 = 2, sauvegarde d20 = 8 (+3 = 11 < 12 : ratée).
    const r = resoudreAttaquePnj(morsure, 14, faces(15, 2, 8), { con: 3 });
    expect(r).toMatchObject({ touche: true, degats: 4, etats: ["poisoned"], sauvegardes: [{ ability: "con", dc: 12, total: 11, passed: false, roll: 8 }] });
  });

  it("V4-154 : les mêmes dés rejoués, la sauvegarde forcée, donnent l'issue réussie sans rien relancer", () => {
    const morsure = npcAttackFromAction(MORSURE_DU_CHIEN)!;
    const garde = desEnregistres(faces(15, 2, 8));
    const rate = resoudreAttaquePnj(morsure, 14, garde.rng, { con: 3 });
    expect(rate.etats).toEqual(["poisoned"]);
    const reussi = resoudreAttaquePnj(morsure, 14, desRejoues(garde.tirages, faces()), { con: 103 });
    expect(reussi).toMatchObject({ touche: true, degats: 4, etats: [], sauvegardes: [{ passed: true, roll: 8 }] });
  });

  it("raté : ni dégâts, ni état, ni sauvegarde", () => {
    const r = resoudreAttaquePnj(npcAttackFromAction(SERRES_DU_ROC)!, 30, faces(2));
    expect(r).toMatchObject({ touche: false, degats: 0, etats: [], sauvegardes: [] });
  });
});

describe("V4-104 — les actions à sauvegarde d'une créature", () => {
  const TOILE = {
    name: "Web (Recharge 5-6)",
    text: "Dexterity Saving Throw: DC 13, one creature the spider can see within 60 feet. Failure: The target has the Restrained condition until the web is destroyed (AC 10; HP 5; Vulnerability to Fire damage; Immunity to Poison and Psychic damage).",
  };
  const SOUFFLE = { name: "Fire Breath (Recharge 5-6)", text: "Dexterity Saving Throw: DC 12, each creature in a 15-foot Cone. Failure: 17 (5d6) Fire damage. Success: Half damage." };
  const SOUFFLE_NOIR = { name: "Acid Breath (Recharge 5-6)", text: "Dexterity Saving Throw: DC 11, each creature in a 15-foot-long, 5-footwide Line. Failure: 22 (5d8) Acid damage. Success: Half damage." };

  it("Araignée géante, Toile : une cible, Entravée sur un échec", () => {
    expect(npcSaveActionFromAction(TOILE)).toEqual({ name: TOILE.name, ability: "dex", dc: 13, zone: null, failDamage: null, failCondition: "restrained", halfOnSuccess: false });
  });

  it("Molosse infernal, Souffle de feu : un cône de 15 pieds, moitié des dégâts sur une réussite", () => {
    const a = npcSaveActionFromAction(SOUFFLE)!;
    expect(a).toMatchObject({ ability: "dex", dc: 12, zone: { shape: "cone", size: 4.5, origin: "self" }, failDamage: { count: 5, faces: 6, bonus: 0, type: "fire" }, halfOnSuccess: true });
    expect(moyenneSauvegarde(a)).toBe(17.5);
    expect(npcSaveActionFromAction(SOUFFLE_NOIR)?.zone).toEqual({ shape: "line", size: 4.5, origin: "self", width: 1.5 });
  });

  it("les dégâts se lancent une fois pour toute la zone, puis une sauvegarde par cible", () => {
    const a = npcSaveActionFromAction(SOUFFLE)!;
    // 5d6 = 3 + 3 + 3 + 3 + 3 = 15 ; la guerrière fait 4 (+1 = 5, ratée), le voleur 18 (+4 = 22, réussie).
    const r = resoudreSauvegardePnj(a, [{ id: "guerriere", sauvegardes: { dex: 1 } }, { id: "voleur", sauvegardes: { dex: 4 } }], faces(3, 3, 3, 3, 3, 4, 18));
    expect(r.degatsLances).toBe(15);
    expect(r.issues).toEqual([
      { id: "guerriere", roll: 4, total: 5, passed: false, degats: 15, etats: [] },
      { id: "voleur", roll: 18, total: 22, passed: true, degats: 7, etats: [] },
    ]);
  });

  it("ce qui ne se lit pas sans doute n'est pas joué", () => {
    expect(npcSaveActionFromAction({ name: "Blinding Breath (Recharge 6)", text: "Dexterity Saving Throw: DC 10, each creature in a 15-foot Cone. Failure: The target has the Blinded condition until the end of the mephit's next turn." })).toBeNull();
    expect(npcSaveActionFromAction({ name: "Bite", text: "Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Piercing damage." })).toBeNull();
  });

  it("V4-153 : une sauvegarde changée par une réaction refait ses dégâts et ses états, sans relancer de dé", () => {
    const souffle = npcSaveActionFromAction(SOUFFLE)!;
    expect(issueDeSauvegardeRefaite(souffle, 15, true)).toEqual({ degats: 7, etats: [] });
    expect(issueDeSauvegardeRefaite(souffle, 15, false)).toEqual({ degats: 15, etats: [] });
    // Esquive totale : rien sur une réussite, la moitié sur un échec ; sauf Neutralisé.
    expect(issueDeSauvegardeRefaite(souffle, 15, true, { conditions: [] })).toEqual({ degats: 0, etats: [] });
    expect(issueDeSauvegardeRefaite(souffle, 15, false, { conditions: [] })).toEqual({ degats: 7, etats: [] });
    expect(issueDeSauvegardeRefaite(souffle, 15, true, { conditions: ["incapacitated"] })).toEqual({ degats: 7, etats: [] });
    const regard = { name: "Regard terrifiant", ability: "wis" as const, dc: 13, zone: null, failDamage: null, failCondition: "frightened", halfOnSuccess: false };
    expect(issueDeSauvegardeRefaite(regard, 0, false)).toEqual({ degats: 0, etats: ["frightened"] });
    expect(issueDeSauvegardeRefaite(regard, 0, true)).toEqual({ degats: 0, etats: [] });
  });

});
