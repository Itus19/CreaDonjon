import { describe, expect, it } from "vitest";
import { nouvellesEtudes, parLEcole, parleDUneLangue, paroleDuSavoir, savoirsNommes, type ParoleDuSavoir } from "@/src/core/rules/etudes";
import type { Etudes } from "@/src/core/rules/etudesEtat";
import { KEEPERS, SAVOIRS } from "@/src/core/worldgen/savoirs";
import { lignesDuSavoir, phraseDeCeQuiSApprend, SAVOIR_FR, type CleDeGesteDuSavoir } from "./etudesFr";

const skips = { key: "c-1", name: "Skips" };
const VERBE: Record<CleDeGesteDuSavoir, ParoleDuSavoir> = { apprendre: "apprendre", ecole: "apprendre", langue: "apprendre", arreter: "arreter", lire: "lire", scribe: "scribe", porter: "porter", remettre: "remettre", vendre: "vendre" };

describe("la carte « Ton savoir » (V4-345)", () => {
  it("chaque bouton écrit une phrase que le moteur relit : le bon verbe, et le savoir nommé, pour les seize", () => {
    const vus = new Set<string>();
    for (const savoir of SAVOIRS) {
      expect(savoirsNommes(SAVOIR_FR[savoir]), savoir).toEqual([savoir]);
      const su: Etudes = { ...nouvellesEtudes(1), savoirs: [{ savoir, jour: 1, garde: false }] };
      const ici = (avec: boolean) => ({ nom: "Brumeval", savoirs: avec ? [{ savoir, keeper: "trade" as const, enseignants: [{ par: "master" as const, refus: null, prixCp: 100 }, { par: "school" as const, refus: null, prixCp: 200 }] }] : [], lettres: { lettres: "trades" as const, langue: null }, jours: 50, langues: [skips], prixLangueCp: 100 });
      const livre = { from: "l", language: skips };
      const lignes = [
        ...lignesDuSavoir({ etudes: undefined, ici: ici(true), livres: [{ livre, nom: "Livre", lisible: true, scribeCp: 5, venteCp: 20 }, { livre, nom: "Livre", lisible: false, scribeCp: 5, venteCp: 20 }], villeDe: (x) => x }),
        ...lignesDuSavoir({ etudes: { ...su, lecon: { quoi: { genre: "langue", langue: skips }, par: "master", cityId: "v", jours: 50, faits: 3, prixCp: 1 } }, ici: ici(false), livres: [{ livre: { ...livre, read: { kind: "knowledge", knowledge: savoir } }, nom: "Traité", lisible: true, scribeCp: null, venteCp: null }], villeDe: (x) => x }),
      ];
      for (const g of lignes.flatMap((l) => l.gestes)) {
        vus.add(g.cle);
        expect(paroleDuSavoir(g.phrase), g.phrase).toBe(VERBE[g.cle]);
        if (g.cle === "apprendre" || g.cle === "ecole" || g.cle === "porter") expect(savoirsNommes(g.phrase), g.phrase).toEqual([savoir]);
        if (VERBE[g.cle] === "apprendre") expect([parleDUneLangue(g.phrase), parLEcole(g.phrase)], g.phrase).toEqual([g.cle === "langue", g.cle === "ecole"]);
      }
    }
    expect([...vus].sort()).toEqual(Object.keys(VERBE).sort());
  });
  it("sans rien appris ni ville qui le dise, la carte est vide ; un savoir gardé se dit sans se livrer", () => {
    expect(lignesDuSavoir({ etudes: undefined, ici: null, livres: [], villeDe: (x) => x })).toEqual([]);
    for (const keeper of KEEPERS) expect(phraseDeCeQuiSApprend({ savoir: "fine_metal", keeper, enseignants: [] }, 50)).toMatch(/^Le beau métal : .+\.$/);
  });
});
