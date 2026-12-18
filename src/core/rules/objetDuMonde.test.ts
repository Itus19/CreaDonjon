import { describe, expect, it } from "vitest";
import { appliquerSurObjet, cleDObjet, objetDeLaScene, objetNomme, ouvertureSansMagie, rangerObjet, type ObjetDuMonde } from "./objetDuMonde";

const porte = (o: Partial<ObjetDuMonde> = {}): ObjetDuMonde => ({ locationId: "auberge", piece: "Cellier", nom: "porte", fermetures: ["lock"], ...o });

describe("V4-116 (G1) — l'objet du monde", () => {
  it("nomme l'objet de la phrase avec le nom du DD fin, et quelques autres", () => {
    expect(objetNomme("Je lance Déblocage sur la porte du cellier")).toBe("porte");
    expect(objetNomme("Déblocage sur le coffre")).toBe("coffre");
    expect(objetNomme("j'ouvre ses menottes par magie")).toBe("menottes");
    expect(objetNomme("je lance Déblocage")).toBeNull();
  });

  it("un objet neuf visé pour l'ouvrir est tenu pour verrouillé ; sinon sans fermeture", () => {
    expect(objetDeLaScene(undefined, { locationId: "a", piece: null, nom: "porte" }, true).fermetures).toEqual(["lock"]);
    expect(objetDeLaScene(undefined, { locationId: "a", piece: null, nom: "porte" }).fermetures).toEqual([]);
  });

  it("Déblocage : une seule fermeture cède à la fois", () => {
    const r = appliquerSurObjet(porte({ fermetures: ["lock", "bar"] }), { op: "open", suppress_minutes: 10, noise_m: 90 }, { lanceurId: "pj", maintenant: 0 });
    expect(r.issue).toBe("deverrouille");
    expect(r.objet.fermetures).toEqual(["bar"]);
    const r2 = appliquerSurObjet(r.objet, { op: "open" }, { lanceurId: "pj", maintenant: 0 });
    expect(r2.objet.fermetures).toEqual([]);
    expect(ouvertureSansMagie(r2.objet, "pj", 0)).toBe("libre");
    expect(appliquerSurObjet(r2.objet, { op: "open" }, { lanceurId: "pj", maintenant: 0 }).issue).toBe("rien_a_ouvrir");
  });

  it("Verrou magique : aucune ouverture sans magie, sauf pour le lanceur", () => {
    const v = appliquerSurObjet(porte({ fermetures: [] }), { op: "lock", magic: true }, { lanceurId: "mage", maintenant: 0 }).objet;
    expect(ouvertureSansMagie(v, "pj", 0)).toBe("verrou_magique");
    expect(ouvertureSansMagie(v, "mage", 0)).toBe("libre");
  });

  it("Déblocage sur un Verrou magique : réprimé 10 minutes, puis il tient de nouveau", () => {
    const v = appliquerSurObjet(porte({ fermetures: [] }), { op: "lock", magic: true }, { lanceurId: "mage", maintenant: 0 }).objet;
    const r = appliquerSurObjet(v, { op: "open", suppress_minutes: 10 }, { lanceurId: "pj", maintenant: 100 });
    expect(r.issue).toBe("verrou_magique_reprime");
    expect(ouvertureSansMagie(r.objet, "pj", 105)).toBe("libre");
    expect(ouvertureSansMagie(r.objet, "pj", 110)).toBe("verrou_magique");
  });

  it("Réparation efface une dégradation ; briser défait les fermetures", () => {
    const brisee = appliquerSurObjet(porte(), { op: "break" }, { lanceurId: "pj", maintenant: 0 });
    expect(brisee.objet).toMatchObject({ degrade: true, fermetures: [] });
    const reparee = appliquerSurObjet(brisee.objet, { op: "repair", max_size_m: 0.3 }, { lanceurId: "pj", maintenant: 0 });
    expect(reparee.issue).toBe("repare");
    expect(reparee.objet.degrade).toBeUndefined();
    expect(appliquerSurObjet(reparee.objet, { op: "repair" }, { lanceurId: "pj", maintenant: 0 }).issue).toBe("rien_a_reparer");
  });

  it("la scène range l'objet sous sa clé (lieu, pièce sans accents, nom)", () => {
    const o = porte({ piece: "Cellier" });
    const objets = rangerObjet(undefined, o);
    expect(objets[cleDObjet(o)]).toEqual(o);
    expect(objetDeLaScene(objets, { locationId: "auberge", piece: "cellier", nom: "porte" })).toEqual(o);
  });
});
