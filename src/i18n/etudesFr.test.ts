import { describe, expect, it } from "vitest";
import { nouvellesEtudes, parLEcole, parleDUneLangue, paroleDuSavoir, savoirsNommes, type ParoleDuSavoir } from "@/src/core/rules/etudes";
import type { Etudes } from "@/src/core/rules/etudesEtat";
import { KEEPERS, SAVOIRS } from "@/src/core/worldgen/savoirs";
import { paroleDEntrainement, sortNomme } from "@/src/core/rules/entrainement";
import type { SortDuMonde } from "@/src/core/worldgen/sortsDeLaVille";
import { lignesDesSorts, lignesDuSavoir, phraseDeCeQuiSApprend, SAVOIR_FR, type CleDeGesteDuSavoir } from "./etudesFr";

const skips = { key: "c-1", name: "Skips" };
const VERBE: Record<Exclude<CleDeGesteDuSavoir, "sort">, ParoleDuSavoir> = { apprendre: "apprendre", ecole: "apprendre", langue: "apprendre", arreter: "arreter", lire: "lire", scribe: "scribe", porter: "porter", remettre: "remettre", vendre: "vendre" };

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
        expect(paroleDuSavoir(g.phrase), g.phrase).toBe(VERBE[g.cle as keyof typeof VERBE]);
        if (g.cle === "apprendre" || g.cle === "ecole" || g.cle === "porter") expect(savoirsNommes(g.phrase), g.phrase).toEqual([savoir]);
        if (VERBE[g.cle as keyof typeof VERBE] === "apprendre") expect([parleDUneLangue(g.phrase), parLEcole(g.phrase)], g.phrase).toEqual([g.cle === "langue", g.cle === "ecole"]);
      }
    }
    expect([...vus].sort()).toEqual(Object.keys(VERBE).sort());
  });
  it("sans rien appris ni ville qui le dise, la carte est vide ; un savoir gardé se dit sans se livrer", () => {
    expect(lignesDuSavoir({ etudes: undefined, ici: null, livres: [], villeDe: (x) => x })).toEqual([]);
    for (const keeper of KEEPERS) expect(phraseDeCeQuiSApprend({ savoir: "fine_metal", keeper, enseignants: [] }, 50)).toMatch(/^Le beau métal : .+\.$/);
  });
});

describe("les sorts à portée (V5-38)", () => {
  const SORTS: SortDuMonde[] = [["lumiere", "Lumière", 1], ["langues", "Compréhension des langues", 2], ["boule", "Boule de feu", 5], ["lecture", "Lire les pensées", 3], ["porte", "Porte", 7]];
  const carte = (p: Partial<Parameters<typeof lignesDesSorts>[0]> = {}) => lignesDesSorts({ ville: "Brumeval", ici: { sorts: SORTS, banni: false }, grimoires: [], connus: new Set(), jourCp: 100, ...p });

  it("chaque bouton écrit une phrase que l'étude relit : le sort nommé, les jours comptés, et rien que la carte du savoir prenne pour elle", () => {
    const gestes = [...carte(), ...carte({ ici: { sorts: [], banni: false }, grimoires: SORTS })].flatMap((l) => l.gestes);
    expect(gestes).toHaveLength(4 + SORTS.length);
    for (const g of gestes) {
      expect(paroleDEntrainement(g.phrase)?.jours, g.phrase).toBeGreaterThan(0);
      expect(g.phrase).toContain(SORTS.find(([cle]) => cle === sortNomme(g.phrase, SORTS.map(([cle, nom]) => ({ cle, nom }))))![1]);
      expect(paroleDuSavoir(g.phrase), g.phrase).toBeNull();
    }
  });
  it("ce qu'il sait déjà ne se propose plus ; au ban, la ville sait et se tait", () => {
    expect(carte({ connus: new Set(SORTS.map(([cle]) => cle)) })).toEqual([{ ville: "Brumeval", texte: "Tu sais déjà tous les sorts qu'on enseigne ici.", gestes: [] }]);
    expect(carte({ ici: { sorts: SORTS, banni: true } })[0]).toMatchObject({ gestes: [], texte: expect.stringContaining("au ban") });
    expect(carte({ ici: { sorts: [], banni: false } })).toEqual([]);
  });
});
