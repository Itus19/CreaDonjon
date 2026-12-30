import { describe, expect, it } from "vitest";
import { TOURNURES } from "@/src/i18n/plume";
import { CIBLES, compterLesMoules, jugerLesCibles, lesPlusPauvres, lireLaPartie, TOURS_PAR_HEURE } from "./banc";
import type { Lot } from "./grammaire";
import { jouerLEssai, type TourDEssai } from "./partieDEssai";

const LOTS: readonly Lot<string>[] = [
  { lot: "a", symbole: "arrivee", textes: ["{ou}.", "{#ouv} {ou}."] },
  { lot: "a-nuit", symbole: "arrivee", si: ["moment:nuit"], textes: ["{#ouv} {ou}, et {#ouv}."] },
  { lot: "o", symbole: "ouv", textes: ["Là,", "Ici,"] },
  { lot: "o-nuit", symbole: "ouv", si: ["moment:nuit"], textes: ["Dans le noir,"] },
];
const tour = (...phrases: [string, string | null][]): TourDEssai => ({ lieu: "", jour: 1, heure: 1, action: "", texte: null, causes: [], phrases: phrases.map(([texte, moule]) => ({ texte, moule })), replique: null });

describe("le compteur", () => {
  it("compte les générales, les précises et chaque emboîtement", () => {
    expect(Object.fromEntries(compterLesMoules(LOTS).map((s) => [s.cle, s.moules]))).toEqual({
      arrivee: 1 + 2,
      "arrivee moment:nuit": 1 + 3 + 3 * 3,
      ouv: 2,
      "ouv moment:nuit": 3,
    });
  });

  it("une boucle ne compte pour rien, et ne tourne pas sans fin", () => {
    expect(compterLesMoules([{ lot: "b", symbole: "b", textes: ["{#b}", "Oui."] }])[0]!.moules).toBeLessThan(10);
  });
});

describe("la lecture", () => {
  const vide = Array.from({ length: CIBLES.heures * TOURS_PAR_HEURE }, () => tour());

  it("sépare la phrase relue au mot près et le moule relu avec d'autres noms", () => {
    const l = lireLaPartie([tour(["Le Fanal.", "a:0"]), tour(["La forge.", "a:0"]), tour(["Le Fanal.", "a:0"], ["Un fait.", null]), tour()], LOTS);
    expect(l).toMatchObject({ tours: 4, muets: 1, phrases: 4, moules: 1, reditesProches: 1, textesRelus: 0.25, moulesRelus: 0.5 });
    expect(l.lectures.get("arrivee")).toBe(3);
  });

  it("oublie ce qui a plus de dix heures", () => {
    expect(lireLaPartie([tour(["Le Fanal.", "a:0"]), ...vide, tour(["Le Fanal.", "a:0"])], LOTS)).toMatchObject({ textesRelus: 0, moulesRelus: 0, reditesProches: 0 });
  });

  it("met en tête ce qui est le plus relu pour le moins de phrases", () => {
    const l = lireLaPartie([tour(["Là, Le Fanal.", "a:1+o:0"], ["Ici, Le Fanal.", "a:1+o:1"], ["Dans le noir,", "o-nuit:0"])], LOTS);
    expect(lesPlusPauvres(compterLesMoules(LOTS), l.lectures).map((s) => s.cle).slice(0, 2)).toEqual(["ouv", "arrivee"]);
  });
});

describe("les cibles", () => {
  it("se jugent sur la vraie plume, et chacune dit si elle est tenue", () => {
    const situations = compterLesMoules(TOURNURES);
    const verdicts = jugerLesCibles(situations, lireLaPartie(jouerLEssai(7, 800), TOURNURES), 0.1);
    expect(verdicts).toHaveLength(5);
    expect(verdicts.at(-1)).toMatchObject({ tenue: true, mesuree: "0,10 ms" });
    expect(situations.every((s) => s.moules >= 3)).toBe(true);
  });
});
