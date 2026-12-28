import { describe, expect, it } from "vitest";
import {
  actionsDeBaseDuVolet,
  correctionDepuisSaisie,
  valeurApresDelta,
  capsuleDuTour,
  cleDeLaLigne,
  droitsDuVolet,
  fractionsAnneauPv,
  libelleMetres,
  visibiliteDuGeste,
 resteAFaire } from "./voletDeCombat";
import { TOUTES_LES_COMMANDES, AUCUNE_COMMANDE } from "./commandesFiche";

describe("fractionsAnneauPv", () => {
  it("donne l'arc des PV, l'arc des PV temporaires et le ton", () => {
    expect(fractionsAnneauPv({ current: 22, max: 28, temp: 5 })).toEqual({ pv: 79, temp: 18, ton: "plein" });
  });
  it("compare en entiers : 5 PV sur 15 est bas", () => {
    expect(fractionsAnneauPv({ current: 5, max: 15, temp: 0 })?.ton).toBe("bas");
  });
  it("à 0 PV l'anneau est hors combat, sans arc", () => {
    expect(fractionsAnneauPv({ current: 0, max: 15, temp: 0 })).toEqual({ pv: 0, temp: 0, ton: "hors" });
  });
  it("plafonne les PV temporaires et refuse un maximum nul", () => {
    expect(fractionsAnneauPv({ current: 10, max: 10, temp: 50 })?.temp).toBe(100);
    expect(fractionsAnneauPv({ current: 0, max: 0, temp: 0 })).toBeNull();
  });
});

describe("capsuleDuTour", () => {
  const combat = { round: 2, turnIndex: 1 };
  it("un budget neuf (rien de dépensé) : tout est disponible, tout le mouvement", () => {
    const c = capsuleDuTour({ budget: null, combat, rang: 2, vitesseMetres: 9 });
    expect(c).toMatchObject({ action: true, bonus: true, attaques: 0, metresRestants: 9, metresTotal: 9, fraction: 100 });
  });
  it("lit le mouvement parcouru dans le budget daté du tour en cours", () => {
    const budget = { at: "2:1", action: 0, bonus: 1, attacks: 1, extraNotMagic: 0, moved: 1.5 };
    const c = capsuleDuTour({ budget, combat, rang: 2, vitesseMetres: 9 });
    expect(c).toMatchObject({ action: false, bonus: true, attaques: 1, metresRestants: 7.5, metresTotal: 9 });
    expect(c.fraction).toBeCloseTo(83.33, 1);
  });
  it("un budget d'un tour passé se lit neuf", () => {
    const budget = { at: "1:1", action: 0, bonus: 0, attacks: 0, extraNotMagic: 0, moved: 9 };
    expect(capsuleDuTour({ budget, combat, rang: 2, vitesseMetres: 9 })).toMatchObject({ action: true, metresRestants: 9 });
  });
  it("le mouvement accordé en plus allonge le total", () => {
    const budget = { at: "2:1", action: 1, bonus: 1, attacks: 0, extraNotMagic: 0, moved: 3, extraMovement: 4.5 };
    expect(capsuleDuTour({ budget, combat, rang: 2, vitesseMetres: 6 })).toMatchObject({ metresRestants: 7.5, metresTotal: 10.5 });
  });
  it("V4-90 : la case Interaction se barre une fois l'interaction gratuite prise ce tour", () => {
    expect(capsuleDuTour({ budget: null, combat, rang: 2, vitesseMetres: 9 }).interaction).toBe(true);
    const budget = { at: "2:1", action: 1, bonus: 1, attacks: 0, extraNotMagic: 0, moved: 0, interaction: true };
    expect(capsuleDuTour({ budget, combat, rang: 2, vitesseMetres: 9 }).interaction).toBe(false);
    expect(capsuleDuTour({ budget: { ...budget, at: "1:1" }, combat, rang: 2, vitesseMetres: 9 }).interaction).toBe(true);
  });
  it("une vitesse nulle donne une barre vide, sans division par zéro", () => {
    expect(capsuleDuTour({ budget: null, combat, rang: 1, vitesseMetres: 0 }).fraction).toBe(0);
  });
});

describe("libelleMetres", () => {
  it("écrit « 7,5 / 10,5 m » en français", () => {
    expect(libelleMetres(7.5, 10.5, "fr")).toBe("7,5 / 10,5 m");
  });
  it("écrit « 7.5 / 10.5 m » en anglais", () => {
    expect(libelleMetres(7.5, 10.5, "en")).toBe("7.5 / 10.5 m");
  });
});

describe("droitsDuVolet", () => {
  it("le MJ a tout, quoi que disent les réglages", () => {
    expect(droitsDuVolet({ estMj: true, commandes: AUCUNE_COMMANDE })).toEqual({ pv: true, epuisement: true, inspiration: true, etats: true });
  });
  it("une joueuse suit les commandes de la table : PV coupé, les autres selon leur champ", () => {
    const commandes = { ...TOUTES_LES_COMMANDES, hp: false, inspiration: false };
    expect(droitsDuVolet({ estMj: false, commandes })).toEqual({ pv: false, epuisement: true, inspiration: false, etats: true });
  });
});

describe("visibiliteDuGeste", () => {
  it("garde la place d'un geste interdit", () => {
    expect(visibiliteDuGeste(true)).toBe("visible");
    expect(visibiliteDuGeste(false)).toBe("hidden");
  });
});

describe("actionsDeBaseDuVolet", () => {
  it("liste les treize actions, dans l'ordre de l'auteur", () => {
    expect(actionsDeBaseDuVolet({ enCombat: true }).map((a) => a.cle)).toEqual([
      "attack", "dodge", "dash", "disengage", "help", "hide", "ready", "grapple", "shove", "search", "study", "influence", "utilize",
    ]);
  });
  it("branche celles que le code sait jouer, en combat seulement", () => {
    const enCombat = Object.fromEntries(actionsDeBaseDuVolet({ enCombat: true }).map((a) => [a.cle, a.branche]));
    expect(enCombat).toMatchObject({ dodge: "commune", dash: "commune", disengage: "commune", help: "aide", hide: "cacher", ready: "pret", attack: "aucune", grapple: "aucune", study: "etudier", influence: "influencer", utilize: "utiliser" });
    expect(actionsDeBaseDuVolet({ enCombat: false }).every((a) => a.branche === "aucune")).toBe(true);
  });
});

describe("resteAFaire (confirmation de fin de tour)", () => {
  const vide = { action: false, bonus: false, attaques: 0, metresRestants: 0 };
  it("tout dépensé : rien à confirmer", () => {
    expect(resteAFaire(vide)).toEqual([]);
  });
  it("liste ce qu'il reste, dans l'ordre du tour", () => {
    expect(resteAFaire({ action: true, bonus: true, attaques: 2, metresRestants: 4.5 })).toEqual(["action", "attaques", "bonus", "mouvement"]);
    expect(resteAFaire({ ...vide, metresRestants: 1.5 })).toEqual(["mouvement"]);
  });
});

describe("corrections à la main (V4-160)", () => {
  it("valeurApresDelta borne de 0 au maximum", () => {
    expect(valeurApresDelta(5, -1, 10)).toBe(4);
    expect(valeurApresDelta(0, -1, 10)).toBe(0);
    expect(valeurApresDelta(10, 1, 10)).toBe(10);
    expect(valeurApresDelta(3, 1, 6)).toBe(4);
  });
  it("correctionDepuisSaisie construit le corps absolu", () => {
    expect(correctionDepuisSaisie("ac", " 17 ")).toEqual({ kind: "ac", value: 17 });
    expect(correctionDepuisSaisie("temp_hp", "0")).toEqual({ kind: "temp_hp", value: 0 });
    expect(correctionDepuisSaisie("initiative", "-2")).toEqual({ kind: "initiative", value: -2 });
  });
  it("correctionDepuisSaisie refuse le vide, le non entier et le hors bornes", () => {
    expect(correctionDepuisSaisie("ac", "")).toBeNull();
    expect(correctionDepuisSaisie("ac", "12,5")).toBeNull();
    expect(correctionDepuisSaisie("ac", "41")).toBeNull();
    expect(correctionDepuisSaisie("temp_hp", "-1")).toBeNull();
  });
});

describe("cleDeLaLigne (V4-166)", () => {
  const ligne = { pv: 12, pvTemporaires: 0, etats: ["prone", "poisoned"] };
  it("ne bouge pas quand rien ne change, l'ordre des états compris", () => {
    expect(cleDeLaLigne({ ...ligne, etats: ["poisoned", "prone"] })).toBe(cleDeLaLigne(ligne));
  });
  it("change avec les PV, les PV temporaires ou un état", () => {
    const cles = [ligne, { ...ligne, pv: 11 }, { ...ligne, pvTemporaires: 5 }, { ...ligne, etats: ["prone"] }].map(cleDeLaLigne);
    expect(new Set(cles).size).toBe(4);
  });
});
