import { describe, expect, it } from "vitest";
import { COUCHES } from "@/src/core/worldgen/history/sim/couches";
import { coutsParGenre, couchesMuettes, faitsParOrigine, mediane, phrasesDuFait, type CoutDeTour, type JourDuReleve } from "@/scripts/partie/releve";
import { pageDuReleve, type Releve } from "@/scripts/partie/page";
import { lireLesOptions } from "@/scripts/partie/fichiers";

const tour = (genre: CoutDeTour["genre"], requetes: number): CoutDeTour => ({ jour: 1, genre, phrase: "x", requetes, vagues: 1, ecritures: 0, octetsLus: 0, octetsEcrits: 0, msMoteur: 0, msBase: 0, ecranRequetes: 0, ecranOctets: 0, sceneOctets: 0 });
const jour = (n: number, textes: string[], fonction: string): JourDuReleve => ({ jour: n, date: "1 mars", saison: "spring", lieu: "Brumeval", croissance: { revisions: n, evenements: n, mondeOctets: 1024 }, tours: [{ phrase: "je <regarde>", refus: null, faits: textes.map((texte) => ({ texte, fonction, genre: "foire" })) }] });

describe("V4-262 — le relevé d'une partie", () => {
  it("rend la médiane et le pire par genre de tour, puis tous genres confondus", () => {
    expect(mediane([])).toBe(0);
    expect(mediane([4, 1, 3, 2])).toBe(2.5);
    const lignes = coutsParGenre([tour("ordinaire", 10), tour("ordinaire", 30), tour("passage d'année", 500)]);
    expect(lignes.map((l) => [l.genre, l.tours, l.requetes, l.requetesMax])).toEqual([["ordinaire", 2, 20, 30], ["passage d'année", 1, 500, 500], ["tous", 3, 30, 500]]);
  });

  it("compte les phrases d'un texte une par une, sans couper un nom ou un nombre", () => {
    expect(phrasesDuFait("Il pleut. La foire bat son plein ! On compte 4 500 morts.")).toEqual(["Il pleut.", "La foire bat son plein !", "On compte 4 500 morts."]);
  });

  it("range chaque fait par couche, garde le premier jour, et dit les couches muettes", () => {
    const jours = [jour(1, ["Le pain manque."], "a#recolte"), jour(4, ["Le pain manque.", "Le blé lève."], "a#recolte"), jour(5, ["Un inconnu passe."], "b#autre")];
    const lignes = faitsParOrigine(jours, [[/^a#recolte/, "recoltes"]]);
    expect(lignes.map((l) => [l.origine, l.montres, l.distincts, l.premierJour])).toEqual([["recoltes", 3, 2, 1], ["à ranger", 1, 1, 5]]);
    expect(couchesMuettes(lignes)).toEqual(COUCHES.filter((c) => c !== "recoltes"));
  });

  it("la page tient en un fichier, échappe ce qui vient de la partie et met deux relevés côte à côte", () => {
    const r: Releve = {
      __v: 1,
      titre: "Essai",
      quand: "aujourd'hui",
      courbes: [{ cle: "population", titre: "Population", unite: "personnes", debut: 0, pas: 10, points: [1, 5, 9] }],
      coherence: [{ theme: "histoire", cle: "famines", libelle: "Famines", valeur: 9, fourchette: { max: 2 }, ecart: true, pourcent: false }],
      partie: { __v: 1, carte: "c", graine: 1, classe: "fighter", annees: 10, empreinte: "e", morts: 0, tours: [tour("ordinaire", 3)], jours: [jour(1, ["Il pleut."], "x")], parTable: {} },
    };
    const seule = pageDuReleve([r]);
    expect(seule).toContain("1 mesure en écart");
    expect(seule).toContain("je &#60;regarde&#62;");
    expect(seule).not.toMatch(/<(?:script|link|img)[^>]+(?:src|href)=/);
    expect(seule).not.toContain('class="cote"');
    const deux = pageDuReleve([r, { __v: 1, titre: "Sans partie", quand: "demain" }]);
    expect(deux).toContain('class="cote"');
    expect(deux).toContain("Ce relevé n'a pas cette partie.");
  });

  it("sépare --sortie et --avec des options dans l'ordre", () => {
    expect(lireLesOptions(["carte.json", "--avec", "a.json", "20"])).toEqual({ positionnels: ["carte.json", "20"], avec: "a.json" });
    expect(() => lireLesOptions(["--sortie"])).toThrow(/chemin/);
  });
});
