import { describe, expect, it } from "vitest";
import { applyDelta } from "./apply";
import { attractionCap, attractionsOf, ATTRACTION_CAP_OUTSIDE, capAttraction, drawAttraction, effectiveAttraction, EMPTY_ORIENTATION, gendersFromPronounSets, orientationText, zOrientation } from "./orientation";

describe("orientation", () => {
  it("le genre se lit sur les pronoms, sans rien deviner", () => {
    expect(gendersFromPronounSets(["she"])).toEqual(["f"]);
    expect(gendersFromPronounSets(["he", "neutral"])).toEqual(["m", "n"]);
    expect(gendersFromPronounSets([])).toEqual([]);
  });

  it("une fiche vide se relit avec trois champs non précisés", () => {
    expect(zOrientation.parse({})).toEqual(EMPTY_ORIENTATION);
  });

  it("vide sur la fiche, tirée à graine fixe : toujours la même", () => {
    const a = effectiveAttraction(EMPTY_ORIENTATION, "sexual", ["f"], 42);
    expect(a).toEqual(effectiveAttraction(EMPTY_ORIENTATION, "sexual", ["f"], 42));
    expect(a).not.toBeNull();
  });

  it("le tirage donne surtout l'autre genre binaire", () => {
    let autre = 0;
    for (let seed = 0; seed < 1000; seed++) if (JSON.stringify(drawAttraction(["m"], seed, "sexual")) === '["f"]') autre++;
    expect(autre).toBeGreaterThan(650);
    expect(autre).toBeLessThan(850);
  });

  it("genre propre inconnu ou neutre : rien à tirer", () => {
    expect(drawAttraction([], 1, "sexual")).toBeNull();
    expect(drawAttraction(["n"], 1, "sexual")).toBeNull();
  });

  it("la fiche précisée l'emporte sur le tirage", () => {
    const o = zOrientation.parse({ sexual: { genders: ["n"] } });
    expect(effectiveAttraction(o, "sexual", ["m"], 1)).toEqual(["n"]);
  });
});

describe("plafond de l'attirance", () => {
  it("l'attirance plafonne pour un personnage hors orientation", () => {
    const cap = attractionCap(["m"], ["m"], ["f"]);
    expect(cap).toBe(ATTRACTION_CAP_OUTSIDE);
    let v = 0;
    for (let i = 0; i < 10; i++) v = capAttraction(applyDelta(v, 30), cap);
    expect(v).toBe(ATTRACTION_CAP_OUTSIDE);
  });

  it("dans l'orientation, rien ne plafonne", () => {
    expect(attractionCap(["f"], ["f"], ["f"])).toBe(100);
  });

  it("une attirance romantique suffit", () => {
    expect(attractionCap([], ["f"], ["f"])).toBe(100);
  });

  it("asexuel·le et aromantique : jamais au-delà du neutre", () => {
    expect(attractionCap([], [], ["m"])).toBe(ATTRACTION_CAP_OUTSIDE);
  });

  it("genre de la cible inconnu ou attirance non tirable : pas de plafond", () => {
    expect(attractionCap(["m"], ["m"], [])).toBe(100);
    expect(attractionCap(null, null, ["f"])).toBe(100);
  });

  it("un plafond ne remonte jamais une valeur plus basse", () => {
    expect(capAttraction(-40, ATTRACTION_CAP_OUTSIDE)).toBe(-40);
  });
});

describe("texte pour le narrateur", () => {
  it("dit l'attirance, les sentiments s'ils diffèrent, le style et les nuances", () => {
    const o = zOrientation.parse({ relational: { style: "monogamous" }, sexual: { genders: ["f", "m"], note: "surtout les marins" } });
    expect(orientationText(["f", "m"], ["f"], o)).toBe("attirance : les femmes et les hommes ; sentiments : les femmes ; exclusif·ve en couple ; surtout les marins");
    expect(orientationText(["m"], ["m"], null)).toBe("attirance : les hommes");
    expect(orientationText(null, null, null)).toBeNull();
  });
});

describe("attractionsOf", () => {
  it("lit la fiche, ou tire à graine fixe d'après l'identifiant", () => {
    const precisee = zOrientation.parse({ sexual: { genders: ["m"] }, romantic: { genders: [] } });
    expect(attractionsOf("a", precisee, ["she"])).toEqual({ sexual: ["m"], romantic: [] });
    expect(attractionsOf("b", null, ["he"])).toEqual(attractionsOf("b", null, ["he"]));
    expect(attractionsOf("c", null, [])).toEqual({ sexual: null, romantic: null });
  });
});
