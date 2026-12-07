import { describe, expect, it } from "vitest";
import { addSketch, emptyScene, type SceneSketch } from "./scene";
import { esquisseInconnue, presentsAVoiler, revelerEsquissesDites, titreVu, TITRE_PAR_DEFAUT } from "./inconnus";

const esquisse = (s: Partial<SceneSketch>): SceneSketch => ({ id: "sk-1", name: "La personne à la cicatrice", trait: "d'âge mûr", zone: "near", timesSpoken: 0, locationId: "auberge", ...s });

describe("titreVu (V3.2-268)", () => {
  it("prend la première proposition de ce qu'on voit, avec une majuscule", () => {
    expect(titreVu("une femme trapue aux bras couverts de farine, qui sent le pain chaud.", [])).toBe("Une femme trapue aux bras couverts de farine");
  });

  it("coupe au point", () => {
    expect(titreVu("Un vieil homme voûté. Il porte une canne.", [])).toBe("Un vieil homme voûté");
  });

  it("tronque au mot un texte trop long", () => {
    const titre = titreVu("un homme immense au visage tanné par le soleil des routes et aux yeux gris comme l'acier des lames", []);
    expect(titre.length).toBeLessThanOrEqual(61);
    expect(titre.endsWith("…")).toBe(true);
  });

  it("refuse un texte qui dit le nom, ou son prénom", () => {
    expect(titreVu("Mabelle, une femme trapue", ["Mabelle Roux"])).toBe(TITRE_PAR_DEFAUT);
    expect(titreVu("une femme trapue que tous appellent Roux", ["Mabelle Roux"])).toBe(TITRE_PAR_DEFAUT);
  });

  it("sans rien de visible : le titre par défaut", () => {
    expect(titreVu(undefined, [])).toBe(TITRE_PAR_DEFAUT);
    expect(titreVu("   ", [])).toBe(TITRE_PAR_DEFAUT);
  });
});

describe("esquisseInconnue", () => {
  it("une esquisse au vrai nom secret est inconnue", () => {
    expect(esquisseInconnue(esquisse({ trueName: "Corwen" }))).toBe(true);
  });
  it("une personne calculée est inconnue", () => {
    expect(esquisseInconnue(esquisse({ id: "calc-123", name: "aubergiste, d'âge mûr" }))).toBe(true);
  });
  it("une esquisse nommée, sans secret, est connue", () => {
    expect(esquisseInconnue(esquisse({ name: "Corwen" }))).toBe(false);
  });
});

describe("revelerEsquissesDites", () => {
  it("le récit dit le vrai nom : l'esquisse le prend, et perd son secret", () => {
    const scene = addSketch(emptyScene("auberge"), esquisse({ trueName: "Corwen" }));
    const { scene: apres, reveles } = revelerEsquissesDites(scene, "« Corwen, pour vous servir », dit l'homme.");
    expect(reveles).toEqual(["Corwen"]);
    expect(apres.sketches[0]).toMatchObject({ name: "Corwen" });
    expect(apres.sketches[0]!.trueName).toBeUndefined();
  });

  it("un récit qui ne le dit pas ne change rien", () => {
    const scene = addSketch(emptyScene("auberge"), esquisse({ trueName: "Corwen" }));
    const { scene: apres, reveles } = revelerEsquissesDites(scene, "L'homme hoche la tête.");
    expect(reveles).toEqual([]);
    expect(apres).toBe(scene);
  });
});

describe("presentsAVoiler", () => {
  const base = { kinds: new Map([["a", "character"], ["b", "character"], ["c", "creature"], ["d", "character"], ["e", "character"]]), decouverts: new Set(["b"]), voiles: new Set(["d"]), revendiques: new Set(["e"]) };

  it("seulement les personnes jamais découvertes, sans nom pour la table, non revendiquées", () => {
    expect(presentsAVoiler(["a", "b", "c", "d", "e"], base)).toEqual(["a"]);
  });
});
