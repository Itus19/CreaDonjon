import { describe, expect, it } from "vitest";
import { ACTIONS_COMMUNES_FR, TOURNER_LE_VENT_FR } from "../../i18n/fr";
import {
  DODGE_MARKER,
  aideDuPnjAllie,
  aideMarker,
  esquiveActive,
  issuesAvecEsquive,
  jouerActionCommune,
  lireActionCommune,
  payerSeCacher,
  lireTournerLeVent,
  nomAideDans,
  sauvegardesAvecAvantage,
} from "./actionsCommunes";
import { budgetForTurn, type TurnBudget } from "./turnBudget";
import { advantageFromMarkers, conditionLabel, expiredMasteryMarkers } from "./weaponMastery";
import { resoudreSauvegardePnj, type NpcSaveAction } from "./actionsDeSauvegarde";

const STAMP = "2:0";
const neuf = (): TurnBudget => budgetForTurn(undefined, STAMP);
const lire = (t: string) => lireActionCommune(t, ACTIONS_COMMUNES_FR);

describe("V4-66 — le lexique des actions communes (sans modèle)", () => {
  it("reconnaît les quatre actions, accents et apostrophes courbes compris", () => {
    expect(lire("J'esquive.")?.action).toBe("dodge");
    expect(lire("je me mets sur la défensive")?.action).toBe("dodge");
    expect(lire("Je me désengage et je recule")?.action).toBe("disengage");
    expect(lire("je fonce vers la porte")?.action).toBe("dash");
    expect(lire("J’aide Garin")?.action).toBe("help");
  });

  it("ne lit pas un mot dans un autre ni une hypothèse", () => {
    expect(lire("je regarde l'esquive du gobelin")).toBeNull();
    expect(lire("si je me désengage, il me suit ?")).toBeNull();
    expect(lire("je foncerai plus tard")).toBeNull();
  });

  it("garde ce qui suit « j'aide » pour trouver l'allié", () => {
    expect(lire("j'aide Garin à frapper")?.reste).toBe("garin a frapper");
    expect(nomAideDans("garin a frapper", ["Garin le forgeron", "Mabelle"])).toBe(0);
    expect(nomAideDans("mabelle", ["Garin", "Mabelle"])).toBe(1);
    expect(nomAideDans("", ["Garin"])).toBe(0);
    expect(nomAideDans("", ["Garin", "Mabelle"])).toBeNull();
    expect(nomAideDans("personne", ["Garin"])).toBeNull();
  });
});

describe("V4-66 — ce que chaque action fait au tour", () => {
  const p = { vitesseMetres: 9, enBonusPermis: [] as string[], attacksPerAction: 1 };

  it("chacune coûte l'action et compte un geste", () => {
    for (const action of ["dodge", "disengage", "dash", "help"] as const) {
      const r = jouerActionCommune(neuf(), action, p);
      expect(r.over).toBe(false);
      expect(r.enBonus).toBe(false);
      expect(r.budget).toMatchObject({ action: 0, gestures: 1 });
    }
  });

  it("se désengager pose `disengaged` ; foncer double le déplacement du tour", () => {
    expect(jouerActionCommune(neuf(), "disengage", p).budget.disengaged).toBe(true);
    expect(jouerActionCommune(neuf(), "dash", p).budget.extraMovement).toBe(9);
  });

  it("l'action dépensée, la Ruse les fait passer en action bonus", () => {
    const apresAttaque: TurnBudget = { ...neuf(), action: 0, gestures: 1 };
    const r = jouerActionCommune(apresAttaque, "disengage", { ...p, enBonusPermis: ["disengage", "dash"] });
    expect(r).toMatchObject({ enBonus: true, over: false });
    expect(r.budget).toMatchObject({ bonus: 0, disengaged: true });
    // Esquiver n'est pas permis en action bonus ici : l'action manque, c'est signalé, jamais refusé.
    expect(jouerActionCommune(apresAttaque, "dodge", { ...p, enBonusPermis: ["disengage"] }).over).toBe(true);
  });

  it("l'action encore libre passe avant l'action bonus", () => {
    expect(jouerActionCommune(neuf(), "dash", { ...p, enBonusPermis: ["dash"] }).enBonus).toBe(false);
  });
});

describe("V4-66 — Esquiver", () => {
  it("une attaque contre une créature qui esquive se fait au désavantage", () => {
    const r = advantageFromMarkers({ attackerSource: "a", attackerConditions: [], targetConditions: [DODGE_MARKER], chosen: "normal" });
    expect(r.advantage).toBe("disadvantage");
    expect(r.notes.join(" ")).toMatch(/esquive/i);
    // L'esquive ne se consomme pas : elle dure jusqu'au début du tour de la créature.
    expect(r.removeFromTarget).toEqual([]);
  });

  it("perdue si elle est Neutralisée ou si sa Vitesse tombe à 0, ou si elle ne voit pas l'attaquant", () => {
    expect(esquiveActive([DODGE_MARKER, "incapacitated"])).toBe(false);
    expect(esquiveActive([DODGE_MARKER, "grappled"])).toBe(false);
    expect(esquiveActive([DODGE_MARKER])).toBe(true);
    const aveugle = advantageFromMarkers({ attackerSource: "a", attackerConditions: [], targetConditions: [DODGE_MARKER], chosen: "normal", targetSeesAttacker: false });
    expect(aveugle.advantage).toBe("normal");
  });

  it("l'avantage choisi et l'esquive s'annulent", () => {
    expect(advantageFromMarkers({ attackerSource: "a", attackerConditions: [], targetConditions: [DODGE_MARKER], chosen: "advantage" }).advantage).toBe("normal");
  });

  it("tombe au début du tour suivant de la créature, pas avant", () => {
    expect(expiredMasteryMarkers([DODGE_MARKER], { startingSource: "x", endingSource: null, round: 2, bearer: "x" })).toEqual([DODGE_MARKER]);
    expect(expiredMasteryMarkers([DODGE_MARKER], { startingSource: "y", endingSource: "x", round: 2, bearer: "x" })).toEqual([]);
  });

  it("se lit « Esquive » à l'écran", () => {
    expect(conditionLabel(DODGE_MARKER)).toBe("Esquive");
  });

  it("donne l'avantage aux sauvegardes de Dextérité", () => {
    expect(sauvegardesAvecAvantage([DODGE_MARKER])).toEqual(["dex"]);
    expect(sauvegardesAvecAvantage([DODGE_MARKER, "stunned"])).toEqual([]);
    const souffle: NpcSaveAction = { name: "Souffle", ability: "dex", dc: 15, zone: null, failDamage: null, failCondition: "prone", halfOnSuccess: false };
    // Deux d20 : 3 puis 18. Sans avantage, 3 + 0 rate ; avec, 18 réussit.
    const des = () => {
      const suite = [2, 17];
      return { nextInt: () => suite.shift() ?? 0 };
    };
    expect(resoudreSauvegardePnj(souffle, [{ id: "pj", sauvegardes: { dex: 0 } }], des()).issues[0]!.passed).toBe(false);
    expect(resoudreSauvegardePnj(souffle, [{ id: "pj", sauvegardes: { dex: 0 }, avantage: ["dex"] }], des()).issues[0]!.passed).toBe(true);
  });
});

describe("V4-66 — Aider, côté PNJ (CAP §2 ter : les mêmes actions)", () => {
  const base = { action: "dodge" as const, allieDuPj: true, survivre: false, pjDebout: true, pjAuContact: true };
  it("un allié du personnage sans attaque utile l'aide au lieu d'esquiver", () => {
    expect(aideDuPnjAllie(base)).toBe(true);
  });
  it("pas un ennemi, pas qui veut survivre, pas si le personnage n'est au contact de personne", () => {
    expect(aideDuPnjAllie({ ...base, allieDuPj: false })).toBe(false);
    expect(aideDuPnjAllie({ ...base, survivre: true })).toBe(false);
    expect(aideDuPnjAllie({ ...base, pjAuContact: false })).toBe(false);
    expect(aideDuPnjAllie({ ...base, pjDebout: false })).toBe(false);
    expect(aideDuPnjAllie({ ...base, action: "attack" })).toBe(false);
  });
});

describe("V4-66 avec V4-105 — l'esquive et les issues des états", () => {
  it("ajoute l'avantage en Dextérité, annule un désavantage, laisse un échec d'office", () => {
    expect(issuesAvecEsquive({}, [DODGE_MARKER])).toEqual({ dex: "advantage" });
    expect(issuesAvecEsquive({ dex: "disadvantage", str: "disadvantage" }, [DODGE_MARKER])).toEqual({ str: "disadvantage" });
    expect(issuesAvecEsquive({ dex: "fail" }, [DODGE_MARKER, "stunned"])).toEqual({ dex: "fail" });
    expect(issuesAvecEsquive({ con: "advantage" }, [])).toEqual({ con: "advantage" });
  });
});

describe("V4-66 — Aider à la table : la marque sur l'allié", () => {
  it("l'allié aidé attaque avec l'avantage, et la marque est consommée", () => {
    const r = advantageFromMarkers({ attackerSource: "garin", attackerConditions: [aideMarker("mabelle")], targetConditions: [], chosen: "normal" });
    expect(r.advantage).toBe("advantage");
    expect(r.removeFromAttacker).toEqual(["aide:mabelle"]);
  });
  it("tombe au début du prochain tour de l'aidant", () => {
    expect(expiredMasteryMarkers([aideMarker("mabelle")], { startingSource: "mabelle", endingSource: null, round: 3 })).toEqual(["aide:mabelle"]);
    expect(expiredMasteryMarkers([aideMarker("mabelle")], { startingSource: "garin", endingSource: "mabelle", round: 3 })).toEqual([]);
    expect(conditionLabel(aideMarker("mabelle"))).toBe("Aidé");
  });
});

describe("V4-187 — « je tourne le vent » (Bourrasque) en solo", () => {
  it("lit la tournure et rend ce qui suit (la cible)", () => {
    expect(lireTournerLeVent("Je tourne la bourrasque vers le gobelin", TOURNER_LE_VENT_FR)).toEqual({ reste: "vers le gobelin" });
    expect(lireTournerLeVent("J'oriente le vent sur l'ogre", TOURNER_LE_VENT_FR)?.reste).toContain("ogre");
  });
  it("ignore une hypothèse et une phrase sans vent", () => {
    expect(lireTournerLeVent("si je tourne le vent, il tombera", TOURNER_LE_VENT_FR)).toBeNull();
    expect(lireTournerLeVent("je tourne la tête", TOURNER_LE_VENT_FR)).toBeNull();
  });
});

describe("V4-195 — Hâte à la table : l'action en plus limitée", () => {
  const epuise = { at: "1:0", action: 0, bonus: 1, attacks: 0, extraNotMagic: 0 };
  it("Foncer, l'action épuisée : l'action en plus le paie, sans dépassement, et double la vitesse", () => {
    const r = jouerActionCommune(epuise, "dash", { vitesseMetres: 9, enBonusPermis: [], attacksPerAction: 1, compterGeste: false, actionLimitee: true });
    expect(r).toMatchObject({ over: false, actionLimitee: true });
    expect(r.budget.action).toBe(0);
    expect(r.budget.extraMovement).toBe(9);
  });
  it("sans Hâte : hors budget", () => {
    expect(jouerActionCommune(epuise, "dash", { vitesseMetres: 9, enBonusPermis: [], attacksPerAction: 1, compterGeste: false }).over).toBe(true);
  });
  it("Esquiver n'entre pas dans l'action en plus", () => {
    expect(jouerActionCommune(epuise, "dodge", { vitesseMetres: 9, enBonusPermis: [], attacksPerAction: 1, compterGeste: false, actionLimitee: true }).over).toBe(true);
  });
  it("Se cacher, l'action épuisée : l'action en plus le paie", () => {
    expect(payerSeCacher(epuise, { enBonusPermis: [], attacksPerAction: 1, actionLimitee: true })).toMatchObject({ over: false, actionLimitee: true });
  });
});
