import { describe, expect, it } from "vitest";
import { demandeVigilant, echangeVigilant, fenetreVigilantOuverte, offreAMontrer, offreVigilant, partenairesVigilant, sansVigilant, VIGILANT, type LigneVigilant } from "./vigilant";

const ligne = (id: string, initiative: number | null, p: Partial<LigneVigilant> = {}): LigneVigilant => ({ id, label: id, initiative, isAlly: true, conditions: [], hidden: false, ...p });
const ILSE = ligne("ilse", 6);
const LIGNES = [ILSE, ligne("brann", 17), ligne("pip", 3), ligne("tobbe", 9, { conditions: ["stunned"] }), ligne("ogre", 12, { isAlly: false }), ligne("cache", 14, { hidden: true })];

describe("V4-191 — l'échange d'Initiative de Vigilant", () => {
  it("la clé de la règle est celle du don", () => expect(VIGILANT).toBe("alert"));

  it("la fenêtre : avant le combat, ou au round 1 tant que le premier tour n'est pas passé", () => {
    expect(fenetreVigilantOuverte({ status: "rolling", round: 0, turn_index: 0 })).toBe(true);
    expect(fenetreVigilantOuverte({ status: "draft", round: 0, turn_index: 0 })).toBe(true);
    expect(fenetreVigilantOuverte({ status: "running", round: 1, turn_index: 0 })).toBe(true);
    expect(fenetreVigilantOuverte({ status: "running", round: 1, turn_index: 1 })).toBe(false);
    expect(fenetreVigilantOuverte({ status: "running", round: 2, turn_index: 0 })).toBe(false);
    expect(fenetreVigilantOuverte({ status: "ended", round: 1, turn_index: 0 })).toBe(false);
  });

  it("tous les alliés avec une Initiative, quel que soit leur rang ; un Neutralisé est marqué, un adversaire ou un caché exclu", () => {
    expect(partenairesVigilant(LIGNES, "ilse")).toEqual([
      { id: "brann", label: "brann", initiative: 17, neutralise: false },
      { id: "pip", label: "pip", initiative: 3, neutralise: false },
      { id: "tobbe", label: "tobbe", initiative: 9, neutralise: true },
    ]);
  });

  it("l'échange permute les deux rangs ; refusé si l'un des deux est Neutralisé, ou sans Initiative", () => {
    expect(echangeVigilant(LIGNES, "ilse", "brann")).toEqual({ ok: true, rangs: { ilse: 17, brann: 6 } });
    expect(echangeVigilant(LIGNES, "ilse", "tobbe")).toEqual({ ok: false, reason: "neutralise" });
    expect(echangeVigilant([{ ...ILSE, conditions: ["incapacitated"] }, ligne("brann", 17)], "ilse", "brann")).toEqual({ ok: false, reason: "neutralise" });
    expect(echangeVigilant(LIGNES, "ilse", "ogre")).toEqual({ ok: false, reason: "pas_un_allie" });
    expect(echangeVigilant([ligne("ilse", null), ligne("brann", 17)], "ilse", "brann")).toEqual({ ok: false, reason: "sans_initiative" });
  });

  it("les clés de la ligne : l'offre, la demande, puis plus rien", () => {
    const once = { autre: "1:0" };
    const offert = offreVigilant(once);
    expect(offert).toEqual({ autre: "1:0", "vigilant:offre": "1" });
    const demande = demandeVigilant({}, "ilse");
    expect(demande).toEqual({ "vigilant:demande": "ilse" });
    expect(sansVigilant({ ...offert, ...demande })).toEqual({ autre: "1:0" });
  });
});

describe("V4-166 — quand montrer l'offre", () => {
  const l = (id: string, initiative: number | null, isAlly = true) => ({ id, label: id, initiative, isAlly, conditions: [], hidden: false });
  it("après son propre jet, et seulement s'il y a avec qui échanger", () => {
    expect(offreAMontrer([l("ilse", null), l("brann", 12)], "ilse")).toBe(false);
    expect(offreAMontrer([l("ilse", 8), l("brann", null)], "ilse")).toBe(false);
    expect(offreAMontrer([l("ilse", 8), l("ogre", 12, false)], "ilse")).toBe(false);
    expect(offreAMontrer([l("ilse", 8), l("brann", 12)], "ilse")).toBe(true);
  });
});
