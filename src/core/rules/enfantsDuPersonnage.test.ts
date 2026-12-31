import { describe, expect, it } from "vitest";
import type { NaissancesDeLaVille } from "../family/naissances";
import { demandeDEnfant, enfantReconnu, joursDAttente, paroleSurUnEnfant, partager, prixDeLAccord, refusDeLEnfant, type DemandeDEnfant } from "./enfantsDuPersonnage";
import { maisonVide, passerLesJours, paroleDeMaison } from "./maisonDuPersonnage";

const VILLE: NaissancesDeLaVille = { instruite: false, part: 0.3, rites: "none", temple: false, unions: "one", enfants: "lesser", accueil: "tolerated", lignage: 0, commerce: 0, servitude: true };
const D: DemandeDEnfant = { voie: "carried", contrat: false, adultes: true, dejaEnAttente: false, pj: { genre: "m", conjoint: { genre: "m" } }, autre: { genre: "f", amitie: 60, conjoint: false }, sterile: false, bourseCp: 0, prixCp: 0, ville: VILLE };

describe("ce que dit le personnage (V4-387)", () => {
  it.each([
    ["Je voudrais adopter un enfant.", "adoption", false],
    ["Mira, voudrais-tu porter notre enfant ?", "carried", false],
    ["Mira, accepterais-tu de porter un enfant pour nous, par contrat ?", "carried", true],
    ["Loïc, voudrais-tu être le père de naissance de mon enfant ?", "donor", false],
    ["Sorya, veux-tu élever un enfant avec moi ?", "shared", false],
    ["Je demande un rite pour avoir un enfant.", "rite", false],
    ["Mira, veux-tu avoir un enfant avec moi ?", "birth", false],
  ] as const)("« %s »", (texte, voie, contrat) => expect(demandeDEnfant(texte)).toEqual({ voie, contrat }));

  it("parler d'enfants n'est pas en demander un", () => {
    for (const t of ["Tu as un enfant ?", "Je veux voir un enfant du village.", "Je porte un enfant sur mes épaules.", "Je veux protéger cet enfant."]) expect(demandeDEnfant(t)).toBeNull();
  });

  it("le nommer, le confier, y renoncer", () => {
    expect(paroleSurUnEnfant("J'appelle mon enfant Élio.")).toEqual({ geste: "nommer", prenom: "Élio" });
    expect(paroleSurUnEnfant("J'appelle mon enfant pour dîner.")).toBeNull();
    expect(paroleSurUnEnfant("Je confie l'enfant au temple.")).toEqual({ geste: "confier" });
    expect(paroleSurUnEnfant("Je renonce à cet accord.")).toEqual({ geste: "renoncer" });
  });

  it("on accepte ou refuse de porter, comme toute proposition", () => {
    expect(paroleDeMaison("J'accepte de porter l'enfant de Mira.")).toBe("accepte");
    expect(paroleDeMaison("Je refuse d'aider Mira à avoir un enfant.")).toBe("refuse");
  });
});

describe("ce que le moteur répond", () => {
  it("jamais avec une personne mineure, et une demande à la fois", () => {
    expect(refusDeLEnfant({ ...D, adultes: false })).toBe("minor");
    expect(refusDeLEnfant({ ...D, dejaEnAttente: true })).toBe("pending");
  });
  it("on porte par don pour qui l'on aime, par contrat pour qui paie", () => {
    expect(refusDeLEnfant(D)).toBeNull();
    expect(refusDeLEnfant({ ...D, autre: { genre: "f", amitie: 30, conjoint: false } })).toBe("not_close");
    // Là où la parenté compte, on le fait plus volontiers.
    expect(refusDeLEnfant({ ...D, autre: { genre: "f", amitie: 30, conjoint: false }, ville: { ...VILLE, lignage: 0.6 } })).toBeNull();
    const contrat = { ...D, contrat: true, autre: { genre: "f" as const, amitie: 0, conjoint: false }, prixCp: 1_000 };
    expect(refusDeLEnfant({ ...contrat, bourseCp: 499 })).toBe("no_money");
    expect(refusDeLEnfant({ ...contrat, bourseCp: 500 })).toBeNull();
    expect(refusDeLEnfant({ ...D, autre: { genre: "m", amitie: 90, conjoint: true } })).toBe("not_possible");
  });
  it("un rite n'existe que si le monde l'admet", () => {
    const rite: DemandeDEnfant = { ...D, voie: "rite", autre: null, bourseCp: 1_000_000, prixCp: 100_000 };
    expect(refusDeLEnfant(rite)).toBe("no_rite");
    expect(refusDeLEnfant({ ...rite, ville: { ...VILLE, rites: "rare" } })).toBe("no_temple");
    expect(refusDeLEnfant({ ...rite, ville: { ...VILLE, rites: "rare", temple: true } })).toBeNull();
    expect(refusDeLEnfant({ ...rite, bourseCp: 1, ville: { ...VILLE, rites: "common" } })).toBe("no_money");
  });
  it("la ville reconnaît l'enfant comme elle le fait pour ses propres foyers", () => {
    const deux = { genre: "m", conjoint: { genre: "m" } } as const;
    expect(enfantReconnu("carried", deux, "enough", VILLE)).toBe(false);
    expect(enfantReconnu("carried", deux, "enough", { ...VILLE, accueil: "ordinary" })).toBe(true);
    expect(enfantReconnu("adoption", deux, "enough", VILLE)).toBe(true);
  });
});

describe("les jours passent", () => {
  const enfant = (x: object) => ({ id: "e", voie: "carried" as const, role: "parent" as const, maniere: "contract" as const, avec: { id: "mira", nom: "Mira" }, cityId: "v", jour: 0, attendu: joursDAttente("carried", 360), soldeCp: partager(prixDeLAccord("carried", 360)).soldeCp, reconnu: true, ...x });
  it("l'enfant arrive au jour dit, et le reste du prix devient une dette", () => {
    const m = { ...maisonVide(0), enfants: [enfant({})] };
    expect(passerLesJours(m, { jour: 269, cityId: "v", joursParAn: 360 }).suites).toEqual([]);
    const r = passerLesJours(m, { jour: 270, cityId: null, joursParAn: 360 });
    expect(r.suites).toMatchObject([{ sorte: "enfant_arrive", enfant: { id: "e" } }]);
    expect(r.maison.enfants).toMatchObject([{ arrive: true, soldeCp: 0 }]);
    expect(r.maison.dettes).toMatchObject([{ avec: "mira", cause: "child", due: true, resteCp: 13_500, depuis: 270 }]);
    expect(passerLesJours(r.maison, { jour: 300, cityId: "v", joursParAn: 360 }).suites).toEqual([]);
  });
  it("quand le personnage a porté pour d'autres, c'est à lui qu'on doit", () => {
    const r = passerLesJours({ ...maisonVide(0), enfants: [enfant({ role: "carries" })] }, { jour: 270, cityId: "v", joursParAn: 360 });
    expect(r.maison.dettes).toMatchObject([{ due: false, cause: "child", parMoisCp: 13_500 }]);
  });
});
