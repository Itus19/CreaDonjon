import { describe, expect, it } from "vitest";
import { appatDejoue, appatSuivi, BRUIT_D_APPAT, BRUIT_D_APPAT_VOISIN, illusionDAppatEnImage, pieceDeLAppat, SILHOUETTE_D_APPAT, CACHETTE, ddDeLEmbuscade, illusionDAppat, illusionDeCachette, suitLAppat, illusionDeFuite, illusionDePiege, imageTenueParLePnj, MUR_DU_PIEGE } from "./illusionsDePnj";
import { incantationDuPnj } from "./npcSpells";
import { examinerIllusion, phraseDIllusionPourLeJoueur, toucherIllusion, trompe } from "./illusion";

const DRAGON = "The dragon casts one of the following spells, requiring no Material components and using Charisma as the spellcasting ability (spell save DC 16): At Will: Detect Magic, Minor Illusion 1/Day Each: Major Image";
const base = { lanceurId: "dragon", lanceurNom: "Le dragon", locationId: "grotte", piece: null, maintenant: 1000, id: "i1", peutSeConcentrer: true };

describe("V4-198 — un PNJ couvre sa fuite d'une illusion", () => {
  it("prend son meilleur sort d'illusion qui lui reste, au DD de sa fiche ; le personnage y croit jusqu'à la percer", () => {
    const incantation = incantationDuPnj([{ name: "Spellcasting", text: DRAGON }])!;
    const r = illusionDeFuite({ ...base, incantation, utilises: {} })!;
    expect(r.sort.key).toBe("major-image");
    expect(r.illusion).toMatchObject({ lanceurId: "dragon", sortCle: "major-image", dd: 16, sens: "image_sound", jusquA: 1010, concentration: true, locationId: "grotte" });
    expect(r.fait).toContain("Le dragon lance Image majeure");
    expect(trompe(r.illusion, "pj")).toBe(true);
    expect(phraseDIllusionPourLeJoueur(r.illusion, "pj")).not.toContain("illusion");
    expect(examinerIllusion(r.illusion, "pj", 15).percee).toBe(false);
    expect(examinerIllusion(r.illusion, "pj", 16).percee).toBe(true);
    expect(toucherIllusion(r.illusion, "pj").percee).toBe(true);
  });

  it("à court d'Image majeure, il prend Illusion mineure (un son) ; sans sort d'illusion ni DD, rien", () => {
    const incantation = incantationDuPnj([{ name: "Spellcasting", text: DRAGON }])!;
    const mineure = illusionDeFuite({ ...base, incantation, utilises: { "spell:major-image": 1 } })!;
    expect(mineure.illusion).toMatchObject({ sortCle: "minor-illusion", sens: "sound", jusquA: 1001 });
    expect(illusionDeFuite({ ...base, incantation: { ...incantation, dd: null }, utilises: {} })).toBeNull();
    expect(illusionDeFuite({ ...base, incantation: { ...incantation, sorts: incantation.sorts.filter((s) => s.key === "detect-magic") }, utilises: {} })).toBeNull();
  });

  it("déjà concentré, il ne prend qu'Illusion mineure ; pour se cacher, il lui faut une image", () => {
    const incantation = incantationDuPnj([{ name: "Spellcasting", text: DRAGON }])!;
    expect(illusionDeFuite({ ...base, incantation, utilises: {}, peutSeConcentrer: false })!.illusion.sortCle).toBe("minor-illusion");
    const cache = illusionDeCachette({ ...base, incantation, utilises: {} })!;
    expect(cache.illusion).toMatchObject({ sortCle: "major-image", apparence: CACHETTE, concentration: true });
    expect(illusionDeCachette({ ...base, incantation, utilises: {}, peutSeConcentrer: false })).toBeNull();
    expect(illusionDeCachette({ ...base, incantation, utilises: { "spell:major-image": 1 } })).toBeNull();
  });

  it("hors combat, il mure la sortie ; sa concentration se suit dans la scène, puis sur sa ligne de combat", () => {
    const incantation = incantationDuPnj([{ name: "Spellcasting", text: DRAGON }])!;
    const piege = illusionDePiege({ ...base, incantation, utilises: {} })!.illusion;
    expect(piege).toMatchObject({ apparence: MUR_DU_PIEGE, concentration: true, sortNom: "Image majeure" });
    expect(imageTenueParLePnj(piege, { entree: { sort: "Image majeure" }, combatEnCours: null, ligne: undefined })).toBe(true);
    expect(imageTenueParLePnj(piege, { entree: undefined, combatEnCours: null, ligne: undefined })).toBe(false);
    expect(imageTenueParLePnj(piege, { entree: { sort: "Bourrasque" }, combatEnCours: null, ligne: undefined })).toBe(false);
    expect(imageTenueParLePnj(piege, { entree: { sort: "Image majeure", combatId: "k" }, combatEnCours: "k", ligne: "Image majeure" })).toBe(true);
    expect(imageTenueParLePnj(piege, { entree: { sort: "Image majeure", combatId: "k" }, combatEnCours: "k", ligne: null })).toBe(false);
    expect(imageTenueParLePnj({ ...piege, concentration: false }, { entree: undefined, combatEnCours: null, ligne: undefined })).toBe(true);
  });

  it("faute d'image, hors combat, il attire le personnage d'un bruit trompeur d'Illusion mineure, sans concentration", () => {
    const incantation = incantationDuPnj([{ name: "Spellcasting", text: DRAGON }])!;
    expect(illusionDePiege({ ...base, incantation, utilises: { "spell:major-image": 1 } })).toBeNull();
    const appat = illusionDAppat({ ...base, incantation, utilises: { "spell:major-image": 1 } })!;
    expect(appat.illusion).toMatchObject({ sortCle: "minor-illusion", sens: "sound", apparence: BRUIT_D_APPAT, concentration: false, dd: 16 });
    expect(phraseDIllusionPourLeJoueur(appat.illusion, "pj")).toContain("On entend");
    expect(trompe(appat.illusion, "pj")).toBe(true);
    // À volonté, il le relance : il tient une demi-heure (une seule minute pour un sort compté).
    expect(appat.illusion.jusquA).toBe(1030);
    const compte = incantationDuPnj([{ name: "Spellcasting", text: "The mage casts one of the following spells, using Intelligence as the spellcasting ability (spell save DC 14): 1/Day Each: Minor Illusion" }])!;
    expect(illusionDAppat({ ...base, incantation: compte, utilises: {} })!.illusion.jusquA).toBe(1001);
    expect(illusionDAppat({ ...base, incantation: { ...incantation, sorts: incantation.sorts.filter((s) => s.key !== "minor-illusion") }, utilises: {} })).toBeNull();
  });
});

describe("V4-198 — l'appât se referme : qui suit le bruit tombe sur son lanceur", () => {
  const incantation = incantationDuPnj([{ name: "Spellcasting", text: DRAGON }])!;
  const appat = illusionDAppat({ ...base, incantation, utilises: {} })!.illusion;
  it("la phrase qui va vers le bruit, pas une autre", () => {
    expect(suitLAppat("Je suis la voix")).toBe(true);
    expect(suitLAppat("je vais voir d'où vient cet appel")).toBe(true);
    expect(suitLAppat("Je m'approche prudemment du bruit")).toBe(true);
    expect(suitLAppat("D'où vient ce cri ? Je cours")).toBe(true);
    expect(suitLAppat("je vais chercher son épée")).toBe(false);
    expect(suitLAppat("j'écoute la voix sans bouger")).toBe(false);
  });
  it("seulement l'appât d'un PNJ auquel le personnage croit encore", () => {
    expect(appatSuivi([appat], "pj", "je suis la voix")?.id).toBe("i1");
    expect(appatSuivi([appat], "pj", "je reste là")).toBeNull();
    expect(appatSuivi([{ ...appat, percee: ["pj"] }], "pj", "je suis la voix")).toBeNull();
    // Percé, il le suit en le sachant : déjoué.
    expect(appatDejoue([{ ...appat, percee: ["pj"] }], "pj", "je suis la voix")?.id).toBe("i1");
    expect(appatDejoue([appat], "pj", "je suis la voix")).toBeNull();
    expect(appatDejoue([{ ...appat, percee: ["pj"] }], "pj", "je reste là")).toBeNull();
    expect(appatSuivi([{ ...appat, lanceurId: "pj" }], "pj", "je suis la voix")).toBeNull();
    expect(appatSuivi([{ ...appat, appat: undefined }], "pj", "je suis la voix")).toBeNull();
  });
  it("surpris si sa Discrétion dépasse la Perception passive du personnage", () => {
    expect(ddDeLEmbuscade(13)).toBe(14);
  });

  it("la voix peut venir d'une pièce voisine du wiki, tirée à graine fixe, jamais la pièce même", () => {
    const pieces = [{ name: "Cuisine", description: "" }, { name: "Cellier", description: "" }];
    expect(pieceDeLAppat(pieces, "cuisine", 0)?.name).toBe("Cellier");
    expect(pieceDeLAppat(pieces, null, 1)?.name).toBe("Cellier");
    expect(pieceDeLAppat([{ name: "Cuisine" }], "Cuisine", 3)).toBeNull();
    const voisin = illusionDAppat({ ...base, incantation, utilises: {}, vers: pieces[1]! })!.illusion;
    expect(voisin.apparence).toBe(`${BRUIT_D_APPAT_VOISIN} « Cellier »`);
    expect(voisin.appat).toEqual({ vers: pieces[1] });
    expect(appatSuivi([voisin], "pj", "je suis la voix")?.id).toBe("i1");
  });

  it("avec Image majeure, l'appât est une silhouette blessée qui appelle à l'aide au fond de la pièce voisine, tenue par concentration", () => {
    const vers = { name: "Cellier", description: "" };
    const image = illusionDAppatEnImage({ ...base, incantation, utilises: {}, vers })!;
    expect(image.sort.key).toBe("major-image");
    expect(image.illusion).toMatchObject({ apparence: `${SILHOUETTE_D_APPAT} « Cellier »`, concentration: true, sens: "image_sound", appat: { vers } });
    expect(phraseDIllusionPourLeJoueur(image.illusion, "pj")).toContain("silhouette blessée");
    expect(appatSuivi([image.illusion], "pj", "je m'approche de la voix")?.id).toBe("i1");
    expect(illusionDAppatEnImage({ ...base, incantation, utilises: { "spell:major-image": 1 }, vers })).toBeNull();
    expect(illusionDAppatEnImage({ ...base, incantation, utilises: {}, vers, peutSeConcentrer: false })).toBeNull();
  });
});
