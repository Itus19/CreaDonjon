import { describe, expect, it } from "vitest";
import { parseMaterial } from "./spellForm";
import { composanteCouteuse, estFocalisation, verifierComposantes, mainsOccupees, refusComposantes, tenuEnMain, trouverComposante } from "./composantes";

describe("les composantes des sorts (V3.2-222)", () => {
  it("compte les mains prises : arme, arme à deux mains, bouclier", () => {
    expect(mainsOccupees([])).toBe(0);
    expect(mainsOccupees([{ arme: { deuxMains: false } }])).toBe(1);
    expect(mainsOccupees([{ arme: { deuxMains: false } }, { bouclier: true }])).toBe(2);
    expect(mainsOccupees([{ arme: { deuxMains: true } }])).toBe(2);
    expect(mainsOccupees([{}, { bouclier: true }])).toBe(2);
  });

  it("laisse libre la main d'une focalisation pour un sort à composante M", () => {
    const tenus = [{ arme: { deuxMains: false } }, { focalisation: true }];
    expect(mainsOccupees(tenus)).toBe(2);
    expect(mainsOccupees(tenus, true)).toBe(1);
    expect(estFocalisation("Baguette")).toBe(true);
    expect(estFocalisation("holy-symbol")).toBe(true);
    expect(estFocalisation("Orbe de cristal")).toBe(true);
    expect(estFocalisation("Épée longue")).toBe(false);
    expect(tenuEnMain({ equipped: true, slot: "off_hand" })).toBe(true);
    expect(tenuEnMain({ equipped: true, slot: "body" })).toBe(false);
    expect(tenuEnMain({ equipped: false, slot: "main_hand" })).toBe(false);
  });

  it("refuse un geste les mains prises, sauf Mage de guerre ; refuse la parole bâillonné", () => {
    const base = { composantes: ["V", "S"], mainsOccupees: 1, etats: [], mageDeGuerre: false };
    expect(refusComposantes(base)).toBeNull();
    expect(refusComposantes({ ...base, mainsOccupees: 2 })).toBe("mains");
    expect(refusComposantes({ ...base, mainsOccupees: 2, mageDeGuerre: true })).toBeNull();
    expect(refusComposantes({ ...base, composantes: ["V"], mainsOccupees: 2 })).toBeNull();
    expect(refusComposantes({ ...base, etats: ["Bâillonné"] })).toBe("bouche");
    expect(refusComposantes({ ...base, composantes: ["S"], etats: ["gagged"] })).toBeNull();
  });

  it("lit une composante coûteuse ou consumée dans le texte du SRD", () => {
    expect(composanteCouteuse(parseMaterial("a diamond worth 50+ GP"))).toMatchObject({ coutPo: 50, consumee: false });
    expect(composanteCouteuse(parseMaterial("a diamond worth 50+ GP"))?.mots).toContain("diamant");
    expect(composanteCouteuse(parseMaterial("burning incense worth 10+ GP, which the spell consumes"))).toMatchObject({ coutPo: 10, consumee: true });
    expect(composanteCouteuse(parseMaterial("a bit of fleece"))).toBeNull();
    expect(composanteCouteuse(undefined)).toBeNull();
  });

  it("trouve l'objet du sac qui tient lieu de composante", () => {
    const diamant = composanteCouteuse(parseMaterial("a diamond worth 50+ GP"))!;
    const sac = [
      { id: "a", nom: "Corde de chanvre", qty: 1, valeurPo: 1 },
      { id: "b", nom: "Petit diamant", qty: 1, valeurPo: 20 },
      { id: "c", nom: "Diamant taillé", qty: 1, valeurPo: 100 },
    ];
    expect(trouverComposante(diamant, sac)).toEqual({ id: "c" });
    expect(trouverComposante(diamant, [{ id: "d", nom: "Diamant", qty: 1, valeurPo: null }])).toEqual({ id: "d" });
    expect(trouverComposante(diamant, [{ id: "e", nom: "Diamant", qty: 0, valeurPo: 100 }])).toBeNull();
    expect(trouverComposante(diamant, sac.slice(0, 2))).toBeNull();
  });

  it("contrôle tout un sort pour un PNJ : dispense de matériel, composante trouvée et consumée", () => {
    const base = { composantes: ["V", "S", "M"], material: parseMaterial("burning incense worth 10+ GP, which the spell consumes"), etats: [], tenus: [], mageDeGuerre: false, couteuses: true, sansMateriel: false, objets: [] };
    expect(verifierComposantes(base)).toEqual({ ok: false, raison: "composante" });
    expect(verifierComposantes({ ...base, sansMateriel: true })).toEqual({ ok: true, consume: null });
    expect(verifierComposantes({ ...base, couteuses: false })).toEqual({ ok: true, consume: null });
    expect(verifierComposantes({ ...base, objets: [{ id: "e", nom: "Encens", qty: 1, valeurPo: null }] })).toEqual({ ok: true, consume: "e" });
    expect(verifierComposantes({ ...base, sansMateriel: true, etats: ["silenced"] })).toEqual({ ok: false, raison: "bouche" });
  });
});
