import { describe, expect, it } from "vitest";
import { climateOf, DEFAULT_WORLD_CLIMATE } from "../weather/climate";
import { BIOMES, type Biome } from "../worldgen/biomes";
import { natureARaconter, DETAILS_MAX } from "./aRaconter";
import { ANIMALS, PLANTS, RESERVE_FAMILIES } from "./catalogue";
import { normaliser } from "./lexique";
import { niveauxDeLaContree, type Contree, type DateDeNature } from "./reserve";

const contree = (biome: Biome): Contree => ({ id: "s1", biome, relief: biome === "marine" ? ["coast"] : [], population: 0, climat: climateOf({ biome }, DEFAULT_WORLD_CLIMATE), graineMeteo: 5, perteDeLAnnee: 0 });
const date = (jour: number, phase: number | null): DateDeNature => ({ jour, phase, joursParAn: 365 });
const TOUTES = new Set(PLANTS.map((p) => p.key));
type Entree = Parameters<typeof natureARaconter>[0];
const dire = (biome: Biome, jour: number, plus: Partial<Entree> = {}) =>
  natureARaconter({ contree: contree(biome), date: date(jour, 0.55), pression: {}, lieu: "bois", nuitNoire: false, savoir: { connues: new Set(), origine: null }, nommer: (_k, nom) => nom, ...plus });
const JOURS = Array.from({ length: 30 }, (_, k) => k + 1);

describe("V4-81 — la nature à raconter", () => {
  it("un à trois détails, les mêmes au même endroit le même jour, d'autres ailleurs ou plus tard", () => {
    for (const b of BIOMES) for (const j of JOURS) {
      const d = dire(b, j);
      expect(d.length).toBeLessThanOrEqual(DETAILS_MAX);
      expect(d.length, b).toBeGreaterThan(0);
      expect(dire(b, j)).toEqual(d);
    }
    expect(new Set(JOURS.map((j) => dire("taiga", j).join())).size).toBeGreaterThan(10);
    expect(JOURS.some((j) => dire("taiga", j, { lieu: "autre" }).join() !== dire("taiga", j).join())).toBe(true);
  });

  it("une plante non reconnue n'est jamais nommée ; connue, ou commune du pays d'origine, elle l'est", () => {
    const noms = PLANTS.map((p) => normaliser(p.name));
    for (const b of BIOMES) for (const j of JOURS) {
      for (const d of dire(b, j).filter((x) => /plante/i.test(x))) {
        expect(d).toContain("ne sait pas nommer");
        expect(noms.filter((n) => n.includes(" ") && normaliser(d).includes(n))).toEqual([]);
        // Ce que seul un savoir dirait (« l'écorce calme la fièvre ») reste au catalogue.
        expect(d).not.toContain(";");
      }
    }
    const nommees = (o: Partial<Entree>) => JOURS.flatMap((j) => dire("taiga", j, o)).filter((d) => d.startsWith("Une plante du pays"));
    expect(nommees({}).length).toBe(0);
    expect(nommees({ savoir: { connues: TOUTES, origine: null } }).length).toBeGreaterThan(20);
    expect(nommees({ savoir: { connues: new Set(), origine: "taiga" } }).length).toBeGreaterThan(20);
    expect(nommees({ savoir: { connues: new Set(), origine: "savanna" } }).length).toBeLessThan(nommees({ savoir: { connues: new Set(), origine: "taiga" } }).length);
  });

  it("les espèces nommées poussent et vivent dans ce biome, sous le nom de ce monde", () => {
    const cles: string[] = [];
    for (const b of ["taiga", "savanna"] as const) {
      cles.length = 0;
      for (const j of JOURS) dire(b, j, { savoir: { connues: TOUTES, origine: null }, nommer: (k) => (cles.push(k), `NOM-${k}`) });
      expect(cles.length).toBeGreaterThan(30);
      for (const k of cles) expect((PLANTS.find((p) => p.key === k)?.wild ?? ANIMALS.find((a) => a.key === k))!.biomes, k).toContain(b);
    }
    expect(JOURS.map((j) => dire("taiga", j, { savoir: { connues: TOUTES, origine: null }, nommer: (k) => `NOM-${k}` }).join()).join()).toContain("NOM-");
  });

  it("les bêtes suivent la réserve : vidée, pas un chant d'oiseau ; la nuit noire, des bruits et aucune plante", () => {
    const vide = Object.fromEntries(RESERVE_FAMILIES.map((f) => [f, 4]));
    expect(dire("taiga", 3, { pression: vide }).join()).toContain("Pas un chant d'oiseau");
    const plein = JOURS.map((j) => dire("temperate_deciduous_forest", j));
    expect(Object.values(niveauxDeLaContree(contree("temperate_deciduous_forest"), date(3, 0.55)))).toContain("abondant");
    expect(plein.flat().some((d) => /traces/i.test(d))).toBe(true);
    const nuit = dire("taiga", 3, { nuitNoire: true });
    expect(nuit).toHaveLength(1);
    expect(nuit[0]).toMatch(/noir/);
  });

  it("sous la neige, on ne voit que des arbres, et les traces sont dans la neige", () => {
    const cles: string[] = [];
    const hiver = JOURS.flatMap((j) => dire("taiga", j, { date: date(j, 0.05), savoir: { connues: TOUTES, origine: null }, nommer: (k, n) => (cles.push(k), n) }));
    expect(hiver.some((d) => d.startsWith("Dans la neige, "))).toBe(true);
    const familles = new Set(cles.flatMap((k) => PLANTS.find((p) => p.key === k)?.wild?.family ?? []));
    expect([...familles]).toEqual(["wood"]);
  });
});
