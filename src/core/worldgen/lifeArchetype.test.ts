import { describe, expect, it } from "vitest";
import { ARCHETYPES_DE_DEPART } from "./archetypes";
import { archetypeDeVie, archetypeDuMetier, metierDesEntrees, VIE_COULEURS } from "./lifeArchetype";

const entree = (label: string, value: string) => ({ label, value });

describe("archetypeDuMetier", () => {
  it("reconnaît les métiers courants, accents et genre compris", () => {
    expect(archetypeDuMetier("Aubergiste")).toBe("personnel_de_lieu");
    expect(archetypeDuMetier("tavernière")).toBe("personnel_de_lieu");
    expect(archetypeDuMetier("Forgeronne")).toBe("artisan");
    expect(archetypeDuMetier("sergent de la garde")).toBe("garde");
    expect(archetypeDuMetier("Grande prêtresse d'Amaunator")).toBe("pretre");
    expect(archetypeDuMetier("colporteur")).toBe("marchand_ambulant");
    expect(archetypeDuMetier("marchande de tissus")).toBe("marchand_etabli");
    expect(archetypeDuMetier("contrebandier")).toBe("malfrat");
    expect(archetypeDuMetier("Baronne")).toBe("noble");
  });

  it("préfère le mot le plus précis : un marchand ambulant n'est pas un marchand établi", () => {
    expect(archetypeDuMetier("marchand ambulant")).toBe("marchand_ambulant");
  });

  it("rend null quand rien n'est lisible", () => {
    expect(archetypeDuMetier("")).toBeNull();
    expect(archetypeDuMetier("mystère")).toBeNull();
  });
});

describe("metierDesEntrees", () => {
  it("lit l'entrée Métier, Profession ou Occupation de l'infobox", () => {
    expect(metierDesEntrees([entree("Âge", "40 ans"), entree("Métier", "aubergiste")])).toBe("aubergiste");
    expect(metierDesEntrees([entree("profession", "forgeron")])).toBe("forgeron");
    expect(metierDesEntrees([entree("Occupation", "garde")])).toBe("garde");
    expect(metierDesEntrees([entree("Âge", "40 ans")])).toBeNull();
  });
});

describe("archetypeDeVie", () => {
  it("une fiche « aubergiste » montre « Personnel de lieu », déduit du métier", () => {
    const a = archetypeDeVie({ routine: null, metier: "aubergiste" });
    expect(a).toMatchObject({ key: "personnel_de_lieu", name: "Personnel de lieu", source: "metier" });
  });

  it("le choix fait à la main l'emporte sur le métier", () => {
    const a = archetypeDeVie({ routine: "pilier_de_bar", metier: "aubergiste" });
    expect(a).toMatchObject({ key: "pilier_de_bar", name: "Pilier de bar", source: "main" });
  });

  it("sans métier lisible : « Reste sur place », sans archétype", () => {
    const a = archetypeDeVie({ routine: null, metier: null });
    expect(a).toEqual({ key: null, name: "Reste sur place", source: "aucun", colorVar: "--pole-neutral" });
  });

  it("une clé inconnue (liste changée depuis) retombe sur le métier", () => {
    expect(archetypeDeVie({ routine: "disparu", metier: "forgeron" })).toMatchObject({ key: "artisan", source: "metier" });
  });

  it("chaque archétype de départ a une couleur de jeton", () => {
    for (const a of ARCHETYPES_DE_DEPART) expect(VIE_COULEURS[a.key]).toMatch(/^--vie-/);
  });
});
