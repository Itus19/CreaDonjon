import { describe, expect, it } from "vitest";
import {
  advantageFromMarkers,
  conditionLabel,
  effectiveMastery,
  expiredMasteryMarkers,
  isWeaponMastered,
  masteryMarker,
  masteryOnAttack,
  parseMasteryMarker,
  studiedAttackMark,
  pousseePossible,
  tacticalMasteryFromText,
  vitesseRalentie,
} from "./weaponMastery";

const NAIVARA = "11111111-1111-4111-8111-111111111111";
const WORG = "22222222-2222-4222-8222-222222222222";

describe("les bottes d'armes maîtrisées (V3.1-148, SRD 5.2.1)", () => {
  it("une arme n'a sa botte que si elle est maîtrisée", () => {
    const choices = { "fighter.weapon_mastery": ["longsword", "shortbow", "dagger"] };
    expect(isWeaponMastered(choices, "longsword")).toBe(true);
    expect(isWeaponMastered(choices, "rapier")).toBe(false);
    expect(isWeaponMastered({}, "longsword")).toBe(false);
  });

  it("une marque se relit : genre, source, round", () => {
    expect(parseMasteryMarker(masteryMarker("sap", NAIVARA, 2))).toEqual({ kind: "sap", source: NAIVARA, round: 2 });
    expect(parseMasteryMarker("prone")).toBeNull();
  });

  it("Sape : touché, la cible porte la marque ; raté, rien", () => {
    const base = { mastery: "sap", targetKey: "participant:w", sourceId: NAIVARA, round: 2, abilityMod: 3, proficiencyBonus: 2, damageType: "slashing" };
    expect(masteryOnAttack({ ...base, verdict: "hit" }).effects).toEqual([{ action: "apply_condition", who: "participant:w", key: masteryMarker("sap", NAIVARA, 2) }]);
    expect(masteryOnAttack({ ...base, verdict: "miss" }).effects).toEqual([]);
  });

  it("Écorchure : raté, des dégâts égaux au modificateur ; Renversement : touché, une sauvegarde de Constitution DD 8 + mod + maîtrise", () => {
    const base = { targetKey: "participant:w", sourceId: NAIVARA, round: 2, abilityMod: 3, proficiencyBonus: 2, damageType: "slashing" };
    expect(masteryOnAttack({ ...base, mastery: "graze", verdict: "miss" }).effects).toEqual([{ action: "deal_damage", who: "participant:w", amount: 3, damage_type: "slashing" }]);
    expect(masteryOnAttack({ ...base, mastery: "graze", abilityMod: 0, verdict: "miss" }).effects).toEqual([]);
    expect(masteryOnAttack({ ...base, mastery: "topple", verdict: "hit" }).toppleSave).toEqual({ ability: "con", dc: 13 });
  });

  it("Poussée : touché, le moteur repousse de 3 m (la table garde l'indication) ; raté, rien", () => {
    const base = { mastery: "push", targetKey: "participant:w", sourceId: NAIVARA, round: 1, abilityMod: 3, proficiencyBonus: 2, damageType: null };
    const r = masteryOnAttack({ ...base, verdict: "hit" });
    expect(r.effects).toEqual([]);
    expect(r.push).toEqual({ metres: 3 });
    expect(r.hints[0]).toMatch(/Poussée/);
    expect(masteryOnAttack({ ...base, verdict: "miss" }).push).toBeUndefined();
  });

  it("Poussée : une créature de taille G au plus ; TG et Gig ne bougent pas ; taille inconnue, Moyenne", () => {
    expect(pousseePossible("large")).toBe(true);
    expect(pousseePossible("tiny")).toBe(true);
    expect(pousseePossible("huge")).toBe(false);
    expect(pousseePossible("gargantuan")).toBe(false);
    expect(pousseePossible(null)).toBe(true);
  });

  it("Ralentissement (V4-119) : touché, la cible porte la marque ; elle perd 3 m, sans cumul ; jamais sous 0", () => {
    const base = { mastery: "slow", targetKey: "participant:w", sourceId: NAIVARA, round: 2, abilityMod: 3, proficiencyBonus: 2, damageType: null };
    const marque = masteryMarker("slow", NAIVARA, 2);
    expect(masteryOnAttack({ ...base, verdict: "hit" }).effects).toEqual([{ action: "apply_condition", who: "participant:w", key: marque }]);
    expect(masteryOnAttack({ ...base, verdict: "miss" }).effects).toEqual([]);
    expect(parseMasteryMarker(marque)).toEqual({ kind: "slow", source: NAIVARA, round: 2 });
    expect(vitesseRalentie(9, [])).toBe(9);
    expect(vitesseRalentie(9, [marque])).toBe(6);
    // Deux attaquants, deux marques : la Vitesse ne baisse qu'une fois.
    expect(vitesseRalentie(9, [marque, masteryMarker("slow", WORG, 2)])).toBe(6);
    expect(vitesseRalentie(1.5, [marque])).toBe(0);
  });

  it("Ralentissement : la marque tombe au début du prochain tour de son auteur, et se lit « Ralenti »", () => {
    const marque = masteryMarker("slow", NAIVARA, 2);
    expect(expiredMasteryMarkers([marque], { startingSource: WORG, endingSource: NAIVARA, round: 3 })).toEqual([]);
    expect(expiredMasteryMarkers([marque], { startingSource: NAIVARA, endingSource: null, round: 3 })).toEqual([marque]);
    expect(conditionLabel(marque)).toBe("Ralenti");
  });

  it("le prochain jet d'attaque : sapé → désavantage ; vexé par cet attaquant → avantage ; les deux s'annulent ; la marque est consommée", () => {
    const sape = masteryMarker("sap", NAIVARA, 2);
    const vexe = masteryMarker("vex", NAIVARA, 2);
    expect(advantageFromMarkers({ attackerSource: WORG, attackerConditions: [sape], targetConditions: [], chosen: "normal" })).toMatchObject({
      advantage: "disadvantage",
      removeFromAttacker: [sape],
      removeFromTarget: [],
    });
    expect(advantageFromMarkers({ attackerSource: NAIVARA, attackerConditions: [], targetConditions: [vexe], chosen: "normal" })).toMatchObject({
      advantage: "advantage",
      removeFromTarget: [vexe],
    });
    // Vexé par un AUTRE attaquant : rien.
    expect(advantageFromMarkers({ attackerSource: WORG, attackerConditions: [], targetConditions: [vexe], chosen: "normal" }).advantage).toBe("normal");
    expect(advantageFromMarkers({ attackerSource: WORG, attackerConditions: [sape], targetConditions: [], chosen: "advantage" }).advantage).toBe("normal");
  });

  it("expiration : Sape au début du prochain tour de son auteur ; Vexation à la fin de son prochain tour", () => {
    const sape = masteryMarker("sap", NAIVARA, 2);
    const vexe = masteryMarker("vex", NAIVARA, 2);
    expect(expiredMasteryMarkers([sape, "prone"], { startingSource: NAIVARA, endingSource: WORG, round: 3 })).toEqual([sape]);
    // La fin du tour même où la Vexation est posée ne l'efface pas ; la fin du tour suivant, si.
    expect(expiredMasteryMarkers([vexe], { startingSource: WORG, endingSource: NAIVARA, round: 2 })).toEqual([]);
    expect(expiredMasteryMarkers([vexe], { startingSource: WORG, endingSource: NAIVARA, round: 3 })).toEqual([vexe]);
  });

  it("une marque se lit « Sapé » ou « Vexé » ; un autre état reste tel quel", () => {
    expect(conditionLabel(masteryMarker("sap", "p1", 2))).toBe("Sapé");
    expect(conditionLabel(masteryMarker("vex", "p1", 2))).toBe("Vexé");
    expect(conditionLabel("À terre")).toBe("À terre");
    expect(conditionLabel("botte:inconnue")).toBe("botte:inconnue");
  });
});

describe("Attaques avisées (Guerrier 13) et Botte tactique (Guerrier 9), V4-70", () => {
  it("Attaques avisées : un raté pose la marque « Étudié » de l'attaquant sur la cible ; un coup au but, rien ; sans l'aptitude, rien", () => {
    const base = { targetKey: "participant:w", sourceId: NAIVARA, round: 4 };
    expect(studiedAttackMark({ ...base, studied: true, verdict: "miss" })).toEqual([{ action: "apply_condition", who: "participant:w", key: masteryMarker("study", NAIVARA, 4) }]);
    expect(studiedAttackMark({ ...base, studied: true, verdict: "hit" })).toEqual([]);
    expect(studiedAttackMark({ ...base, studied: false, verdict: "miss" })).toEqual([]);
  });

  it("la marque « Étudié » donne l'avantage à la prochaine attaque de CET attaquant, et se consomme ; avec Vexation, les deux partent", () => {
    const etudie = masteryMarker("study", NAIVARA, 4);
    const vexe = masteryMarker("vex", NAIVARA, 4);
    expect(advantageFromMarkers({ attackerSource: NAIVARA, attackerConditions: [], targetConditions: [etudie], chosen: "normal" })).toMatchObject({
      advantage: "advantage",
      removeFromTarget: [etudie],
    });
    expect(advantageFromMarkers({ attackerSource: WORG, attackerConditions: [], targetConditions: [etudie], chosen: "normal" }).advantage).toBe("normal");
    expect(advantageFromMarkers({ attackerSource: NAIVARA, attackerConditions: [], targetConditions: [etudie, vexe], chosen: "normal" }).removeFromTarget).toEqual([vexe, etudie]);
  });

  it("« Étudié » finit comme Vexation, à la fin du prochain tour de l'attaquant, et se lit « Étudié »", () => {
    const etudie = masteryMarker("study", NAIVARA, 4);
    expect(expiredMasteryMarkers([etudie], { startingSource: WORG, endingSource: NAIVARA, round: 4 })).toEqual([]);
    expect(expiredMasteryMarkers([etudie], { startingSource: WORG, endingSource: NAIVARA, round: 5 })).toEqual([etudie]);
    expect(expiredMasteryMarkers([etudie], { startingSource: NAIVARA, endingSource: WORG, round: 5 })).toEqual([]);
    expect(conditionLabel(etudie)).toBe("Étudié");
  });

  it("Botte tactique : la phrase choisit Poussée, Ralentissement ou Sape ; rien d'autre", () => {
    expect(tacticalMasteryFromText("Je frappe le garde pour le repousser contre le mur")).toBe("push");
    expect(tacticalMasteryFromText("je le pousse d'un coup d'épée")).toBe("push");
    expect(tacticalMasteryFromText("J'entaille sa jambe pour le ralentir")).toBe("slow");
    expect(tacticalMasteryFromText("je frappe en le sapant")).toBe("sap");
    expect(tacticalMasteryFromText("Je sape sa garde")).toBe("sap");
    expect(tacticalMasteryFromText("j'attaque le gobelin")).toBeNull();
    expect(tacticalMasteryFromText("je me repose")).toBeNull();
  });

  it("la botte jouée : celle de l'arme, remplacée seulement par une botte tactique permise, et seulement si l'arme est maîtrisée", () => {
    expect(effectiveMastery({ weaponMastery: "vex", mastered: true, override: "sap", tacticalMaster: true })).toBe("sap");
    expect(effectiveMastery({ weaponMastery: "vex", mastered: true, override: "sap", tacticalMaster: false })).toBe("vex");
    expect(effectiveMastery({ weaponMastery: "vex", mastered: false, override: "sap", tacticalMaster: true })).toBeNull();
    expect(effectiveMastery({ weaponMastery: "vex", mastered: true, override: null, tacticalMaster: true })).toBe("vex");
    expect(effectiveMastery({ weaponMastery: null, mastered: true, override: "push", tacticalMaster: true })).toBeNull();
  });
});

describe("marques du moine (V4-172)", () => {
  it("une cible ébranlée donne l'avantage à tout attaquant, une fois", () => {
    const r = advantageFromMarkers({ attackerSource: "allie", attackerConditions: [], targetConditions: ["moine:ouverture:m1"], chosen: "normal" });
    expect(r.advantage).toBe("advantage");
    expect(r.removeFromTarget).toEqual(["moine:ouverture:m1"]);
  });
  it("les marques s'éteignent au bon tour et se nomment", () => {
    expect(expiredMasteryMarkers(["moine:ouverture:m1", "moine:hesite"], { startingSource: "m1", endingSource: null, round: 2, bearer: "c" })).toEqual(["moine:ouverture:m1"]);
    expect(expiredMasteryMarkers(["moine:hesite"], { startingSource: "c", endingSource: null, round: 2, bearer: "c" })).toEqual(["moine:hesite"]);
    expect(conditionLabel("moine:hesite")).toBe("Hésitant");
    expect(conditionLabel("moine:ouverture:m1")).toBe("Ébranlé");
  });
});
