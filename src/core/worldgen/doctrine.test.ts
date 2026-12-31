import { describe, expect, it } from "vitest";
import { doctrineDeLaFoi, doctrineEnBref } from "@/src/i18n/doctrineFr";
import { CLES_D_ECARTS } from "./courants";
import { dieuDeLaCarte, dieuxDeLaFoi, doctrineDe, ecartsHerites, faitsDesFois, type FoiSuivie } from "./doctrine";
import { DOMAINES, FORMES_DE_FOI, zFaitsDeFoi, type FormeDeFoi } from "./doctrineFaits";
import { NB_VALEURS, rangDeValeur } from "./valeurs";
import type { WorldReligion } from "./world";

const religion = (p: Partial<WorldReligion> = {}): WorldReligion => ({ id: "r1", name: "Ordre du Soleil", kind: "organized", cultureId: "p1", centerSiteId: null, ...p });
const plates = (axes: Record<number, number> = {}) => Array.from({ length: NB_VALEURS }, (_, a) => axes[a] ?? 0);
const suivie = (p: Partial<FoiSuivie> = {}): FoiSuivie => ({ id: "r1", racine: "r1", born: null, inherited: [], villes: [{ poids: 1, valeurs: plates() }], ...p });
const faits = (r: WorldReligion, f: Partial<FoiSuivie> = {}, graine = 7) => faitsDesFois({ graine, religions: [r], peuples: new Map([["p1", 10]]), langues: new Map(), fois: [suivie(f)], monde: [{ poids: 1, valeurs: plates() }] })[0]!;
const rangEcart = (c: string) => (CLES_D_ECARTS as readonly string[]).indexOf(c);

describe("les dieux d'une foi (V4-384)", () => {
  it("lit le dieu de la carte, et son domaine dans l'épithète", () => {
    expect(dieuDeLaCarte("Napsahaikaa, The Mother of the Word")).toEqual({ nom: "Napsahaikaa", domaine: "word" });
    expect(dieuDeLaCarte("Tresey")).toEqual({ nom: "Tresey", domaine: null });
    expect(dieuDeLaCarte(undefined)).toBeNull();
    const f = faits(religion({ form: "Polytheism", deity: "Napsahaikaa, The Mother of the Word" }));
    expect(f.gods[0]).toEqual(["Napsahaikaa", DOMAINES.indexOf("word")]);
  });

  it("suit la forme : un seul dieu, deux puissances, aucun ; jamais deux fois le même nom ni le même domaine", () => {
    for (let graine = 0; graine < 150; graine++) {
      const de = (forme: FormeDeFoi) => dieuxDeLaFoi({ graine, forme, deity: null, motifs: [], climat: null, langue: null });
      expect(de("monotheism")).toHaveLength(1);
      expect(de("dualism")).toHaveLength(2);
      expect(de("philosophy")).toHaveLength(0);
      const plusieurs = de("polytheism");
      expect(plusieurs.length).toBeGreaterThan(1);
      expect(new Set(plusieurs.map((d) => d[0])).size).toBe(plusieurs.length);
      expect(new Set(plusieurs.map((d) => d[1])).size).toBe(plusieurs.length);
    }
  });

  it("un courant garde les dieux de sa religion mère", () => {
    const r = religion();
    expect(faits(r, { id: "courant", racine: "r1", born: [0, 412] }).gods).toEqual(faits(r).gods);
  });

  it("les faits passent le schéma, pour toute forme de carte", () => {
    for (const form of ["Polytheism", "Cult", "Non-theism", "Forme inconnue", undefined]) expect(zFaitsDeFoi.safeParse(faits(religion({ form }))).success).toBe(true);
  });
});

describe("la doctrine", () => {
  it("est la même à chaque lecture", () => {
    const f = faits(religion());
    expect(doctrineDe(f, ["long_fasts"])).toEqual(doctrineDe(f, ["long_fasts"]));
  });

  it("suit ce que tiennent ses fidèles : les mœurs changent, les dogmes aussi, pas les dieux", () => {
    const a = rangDeValeur("warlike");
    const paix = faits(religion(), { villes: [{ poids: 1, valeurs: plates({ [a]: -0.8 }) }] });
    const force = faits(religion(), { villes: [{ poids: 1, valeurs: plates({ [a]: 0.8 }) }] });
    expect(doctrineDe(paix, []).valeurs[0]).toEqual({ valeur: "warlike", haut: false });
    expect(doctrineDe(force, []).valeurs[0]).toEqual({ valeur: "warlike", haut: true });
    expect(paix.gods).toEqual(force.gods);
  });

  it("les écarts du courant pèsent, et un écart renié par un plus jeune tombe", () => {
    const f = faits(religion());
    expect(doctrineDe(f, ["holy_war"]).valeurs).toContainEqual({ valeur: "warlike", haut: true });
    const [guerre, sans, jeune] = [rangEcart("holy_war"), rangEcart("no_weapons"), rangEcart("long_fasts")];
    expect(ecartsHerites([[guerre, jeune]], [sans])).toEqual([jeune]);
  });

  it("se dit en entier pour toute forme et toute foi, sans mot manquant", () => {
    for (let k = 0; k < FORMES_DE_FOI.length * 6; k++) {
      const valeurs = plates(Object.fromEntries(Array.from({ length: NB_VALEURS }, (_, a) => [a, ((a * 7 + k * 5) % 21) / 10 - 1])));
      const f = { ...faits(religion(), { villes: [{ poids: 1, valeurs }], born: [k % 7, 300 + k], inherited: [k % CLES_D_ECARTS.length] }, k), form: k % FORMES_DE_FOI.length };
      const d = doctrineDeLaFoi({ doctrine: f, ways: [] })!;
      expect(d.dogmes.length).toBeGreaterThanOrEqual(2);
      expect(d.rites.length).toBeGreaterThanOrEqual(2);
      expect(new Set(d.dogmes).size).toBe(d.dogmes.length);
      expect(JSON.stringify(d)).not.toMatch(/undefined|null null/);
      expect(d.condamne.filter((x) => d.admet.includes(x))).toEqual([]);
    }
  });

  it("une ville écrite avant ce ticket n'en dit rien", () => {
    expect(doctrineDeLaFoi({ ways: [] })).toBeNull();
    expect(doctrineEnBref({ ways: [] })).toBeNull();
    expect(doctrineEnBref({ ways: [], doctrine: faits(religion({ form: "Monotheism", deity: "Gafordge" })) })).toMatch(/Gafordge/);
  });
});
