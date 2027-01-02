import { describe, expect, it } from "vitest";
import { gestesDeFoiEnVue } from "../psyche/gestesDeFoiEnVue";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import { loiDeLaVille } from "../worldgen/loi";
import { MORES_AXES, type MoresAxis } from "../worldgen/moeurs";
import { foiEcriteALaMain } from "./foi";
import { commentOnTient, porteeDuBruit, quiLApprend, ressentiDe, retenirQuiSait, seuilDuSecret, zFoiEnVue, type FoiEnVue } from "./foiEnVue";

const ville = (v: Partial<Record<MoresAxis, number>>, faiths: object[] = []): SettlementBlockData =>
  zSettlementBlockData.parse({
    __v: 1, seed: 7, population: 4_000, zone: "ville", wealth: "modeste", biome: "grassland", climate: { mean_temp_c: 12 },
    history_present: { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, mores: MORES_AXES.map((k) => Math.round((v[k] ?? 0) * 10)), worship: 1, faiths },
  });
const courant = (name: string, share: number, status = "first") => ({ id: name, name, family: null, share, status, ways: [] });
const DU_SANG = { nom: "Autel du Sang", ...foiEcriteALaMain("Autel du Sang", ["war"]), ways: ["holy_war"] };
const DU_DON = { nom: "Table Ouverte", ...foiEcriteALaMain("Table Ouverte", ["hearth"]), ways: ["poverty"] };
const tenir = (v: SettlementBlockData, f: typeof DU_SANG) => commentOnTient(v, loiDeLaVille(v), f);
const vue = (plus: Partial<FoiEnVue> = {}): FoiEnVue => ({ of: DU_SANG.nom, creed: { facts: DU_SANG.faits, ways: [...DU_SANG.ways] }, sus: {}, villes: {}, ...plus });

describe("comment une ville tient une foi (V5-80)", () => {
  it("la ville paisible méprise la foi du sang et nomme son crime, la ville guerrière non ; celle du don passe partout mieux qu'elle chez les paisibles", () => {
    const paisible = ville({ warlike: -0.8 });
    const guerriere = ville({ warlike: 0.9 });
    expect(tenir(paisible, DU_SANG)).toMatchObject({ accueil: "despised", delits: expect.arrayContaining(["murder"]) });
    expect(["welcomed", "indifferent"]).toContain(tenir(guerriere, DU_SANG).accueil);
    expect(["welcomed", "indifferent"]).toContain(tenir(paisible, DU_DON).accueil);
  });

  it("la foi la plus suivie n'est jamais jugée ; celle que l'État pourchasse l'est par la loi, mais qui la suit en secret s'en réjouit", () => {
    const v = ville({ warlike: -0.8 }, [courant("Autel du Sang", 9)]);
    expect(tenir(v, DU_SANG).accueil).toBe("own");
    const cachee = ville({}, [courant("Table Ouverte", 1), courant("Autel du Sang", 9, "hidden")]);
    expect(tenir(cachee, DU_SANG).accueil).toBe("hunted");
    const avis = Array.from({ length: 60 }, (_, graine) => ressentiDe({ graine, ville: cachee, foi: DU_SANG.nom, accueil: "hunted" }));
    expect(avis.some((a) => a.complice && a.delta > 0)).toBe(true);
    expect(avis.some((a) => !a.complice && a.delta < 0)).toBe(true);
  });
});

describe("qui sait", () => {
  it("personne ne l'apprend sans l'avoir vu ni entendu ; le bruit part le lendemain et grandit", () => {
    const presents = Array.from({ length: 100 }, (_, i) => `p${i}`);
    const appris = (foi: FoiEnVue, jour: number, vu = false) => quiLApprend({ foi, cityId: "c", presents, vu, jour, graine: 7 });
    expect(appris(vue(), 50)).toEqual([]);
    const foi = retenirQuiSait(vue(), { cityId: "c", jour: 10, appris: ["p0"], temoins: 5 });
    expect(zFoiEnVue.parse(foi)).toEqual(foi);
    expect(appris(foi, 10)).toEqual([]);
    const demain = appris(foi, 11).length;
    expect(demain).toBeGreaterThan(5);
    expect(appris(foi, 13).length).toBeGreaterThan(demain);
    expect(porteeDuBruit(foi.villes.c, 1_000)).toBe(0.8);
    expect(appris(foi, 10, true).map((a) => a.id)).not.toContain("p0");
  });

  it("le seuil du secret monte avec les gens, sans dépasser 15", () => expect([1, 3, 40].map(seuilDuSecret)).toEqual([10, 12, 15]));
});

describe("les gestes", () => {
  it.each([
    ["Je dis quelle est ma foi.", ["tell_faith"]],
    ["Je porte le signe de ma foi.", ["wear_sign"]],
    ["Je vais cacher mon symbole sacré.", ["hide_sign"]],
    ["Je prie en cachette.", ["pray_in_secret"]],
    ["Je fais ma prière.", ["rite"]],
    ["Je prie le garde de me laisser passer.", []],
    ["Je ne dis pas ma foi.", []],
  ])("« %s »", (phrase, lus) => expect(gestesDeFoiEnVue(phrase)).toEqual(lus));
});
