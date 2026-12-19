import { describe, expect, it } from "vitest";
import { choseABriserNommee, frapperLaChose, profilDeLaChose } from "./chosesABriser";
import { objetDeLaScene, ouvertureSansMagie } from "./objetDuMonde";

describe("V4-189 — la chose qu'on brise", () => {
  it("« je frappe la porte » la vise ; « je frappe à la porte » toque ; un mur n'en est pas une", () => {
    expect(choseABriserNommee("Je frappe la porte de toutes mes forces")).toMatchObject({ nom: "porte", libelle: "la porte", matiere: "wood", taille: "medium" });
    expect(choseABriserNommee("je frappe à la porte")).toBeNull();
    expect(choseABriserNommee("je frappe le mur")).toBeNull();
    expect(choseABriserNommee("j'abats ma hache sur le cadenas")).toMatchObject({ nom: "cadenas", matiere: "iron", taille: "tiny" });
  });

  it("une porte légère est fragile, une solide résistante, une renforcée a un seuil de dégâts", () => {
    const porte = choseABriserNommee("je frappe la porte")!;
    expect(profilDeLaChose(porte, "flimsy")).toMatchObject({ ac: 15, hp: 4, seuil: null });
    expect(profilDeLaChose(porte, "sturdy")).toMatchObject({ ac: 15, hp: 18, seuil: null });
    expect(profilDeLaChose(porte, "reinforced")).toMatchObject({ ac: 15, hp: 18, seuil: 5 });
  });

  it("« je frappe la porte » lui retire des PV ; sous son seuil, le coup ne lui fait rien ; à 0 PV elle cède", () => {
    const porte = choseABriserNommee("je frappe la porte")!;
    const profil = profilDeLaChose(porte, "reinforced");
    const neuve = objetDeLaScene(undefined, { locationId: "l", piece: null, nom: "porte" }, true);

    const sous = frapperLaChose(neuve, porte, profil, [{ type: "slashing", montant: 4 }]);
    expect(sous.objet).toBe(neuve);
    expect(sous.fait).toContain("sous son seuil de dégâts (5)");

    const touche = frapperLaChose(neuve, porte, profil, [{ type: "slashing", montant: 7 }]);
    expect(touche.objet.degats).toBe(7);
    expect(touche.fait).toBe("La porte subit 7 dégâts (11 PV sur 18, CA 15).");
    expect(ouvertureSansMagie(touche.objet, "pj", 0)).toBe("fermee");

    const cede = frapperLaChose(touche.objet, porte, profil, [{ type: "slashing", montant: 12 }]);
    expect(cede.cede).toBe(true);
    expect(cede.objet).toMatchObject({ degats: 18, degrade: true, fermetures: [] });
    expect(ouvertureSansMagie(cede.objet, "pj", 0)).toBe("libre");
    expect(frapperLaChose(cede.objet, porte, profil, [{ montant: 3 }]).fait).toBe("La porte est déjà en morceaux.");
  });

  it("le poison ne l'entame pas (immunité des objets)", () => {
    const coffre = choseABriserNommee("je frappe le coffre")!;
    const r = frapperLaChose(objetDeLaScene(undefined, { locationId: "l", piece: null, nom: "coffre" }, true), coffre, profilDeLaChose(coffre, "sturdy"), [{ type: "poison", montant: 9 }]);
    expect(r.fait).toContain("le coup ne lui fait rien");
  });
});
