import { describe, expect, it } from "vitest";
import { BIOMES } from "./biomes";
import { accueilDe, chanceDeRessource, fertiliteDe, fragiliteDe, lieuDe, metiersDe, natureDeRuine, rendementDuLieu, RESSOURCES, ressourcesDe } from "./milieu";

const plaine = lieuDe({ biome: "grassland", climate: { mean_temp_c: 12, precipitation: 55, elevation_m: 100 }, river: true });
const steppe = lieuDe({ biome: "cold_desert", climate: { mean_temp_c: 4, precipitation: 15, elevation_m: 900 } });
const alpage = lieuDe({ biome: "taiga", climate: { mean_temp_c: 1, precipitation: 60, elevation_m: 2_600 } });

describe("le milieu de vie (V4-40)", () => {
  it("une plaine arrosée nourrit plus qu'une montagne, qui nourrit plus qu'un désert froid", () => {
    expect(fertiliteDe(plaine)).toBeGreaterThan(1);
    expect(fertiliteDe(plaine)).toBeGreaterThan(2 * fertiliteDe(alpage));
    expect(fertiliteDe(steppe)).toBeLessThan(0.3);
  });

  it("un fleuve arrose une terre sèche", () => {
    const sec = { biome: "hot_desert" as const, climate: { mean_temp_c: 24, precipitation: 5 } };
    expect(fertiliteDe(lieuDe({ ...sec, river: true }))).toBeGreaterThan(2 * fertiliteDe(lieuDe(sec)));
  });

  it("chaque terre cède à sa manière, et une pente ou un champ irrigué plus vite qu'un limon", () => {
    expect(natureDeRuine(lieuDe({ biome: "hot_desert", climate: { precipitation: 5 }, river: true }))).toBe("salt");
    expect(natureDeRuine(alpage)).toBe("erosion");
    expect(natureDeRuine(lieuDe({ biome: "temperate_deciduous_forest" }))).toBe("deforestation");
    expect(natureDeRuine(lieuDe({ biome: "grassland", climate: { precipitation: 30 } }))).toBe("dust");
    expect(natureDeRuine(plaine)).toBe("exhaustion");
    expect(fragiliteDe(alpage)).toBeGreaterThan(2 * fragiliteDe(plaine));
  });

  it("les ressources se tirent à graine fixe, suivent le relief, et la carte l'emporte", () => {
    const combien = (l: typeof plaine) => Array.from({ length: 1_000 }, (_, k) => ressourcesDe(7, `v-${k}`, l)).filter((r) => r.includes("metal")).length;
    expect(Math.abs(combien(alpage) / 1_000 - chanceDeRessource("metal", alpage))).toBeLessThan(0.06);
    expect(Math.abs(combien(plaine) / 1_000 - chanceDeRessource("metal", plaine))).toBeLessThan(0.03);
    expect(ressourcesDe(7, "v-1", alpage)).toEqual(ressourcesDe(7, "v-1", alpage));
    expect(ressourcesDe(7, "v-1", plaine, ["salt"], [])).toEqual(["salt"]);
    expect(chanceDeRessource("timber", steppe)).toBe(0);
  });

  it("les métiers d'une ville suivent sa terre", () => {
    const cles = (r: Parameters<typeof metiersDe>[1], l = plaine, port = false) => metiersDe(l, r, 3_000, port).map((m) => m.key);
    expect(cles(["metal"])).toContain("mineur·euse");
    expect(cles([])).not.toContain("mineur·euse");
    expect(cles([], lieuDe({ biome: "grassland", climate: { coastal: true } }), true)).toEqual(expect.arrayContaining(["pêcheur·euse", "marin"]));
    const toutes = metiersDe(plaine, RESSOURCES, 50_000, true);
    expect(new Set(toutes.map((m) => m.key)).size).toBe(toutes.length);
  });
});

describe("la terre en champs croisés (V5-17, §35.3)", () => {
  const terre = (p: number, relief: number, l: { biome?: "temperate_deciduous_forest" | "grassland" | "wetland"; river?: boolean } = {}) =>
    lieuDe({ biome: l.biome ?? "temperate_deciduous_forest", climate: { mean_temp_c: 12, precipitation: p }, river: l.river, land: { relief, eauVoisine: false, marais: l.biome === "wetland" } });

  it.each([
    ["une plaine au bord d'un fleuve", terre(27, 1, { river: true }), 14.5],
    ["la même sans eau proche", terre(27, 1), 12.5],
    ["un versant du même biome", terre(42, 17), 8.5],
    ["un marais", terre(32, 0, { biome: "wetland" }), 8.6],
    ["une prairie sèche", terre(15, 1, { biome: "grassland" }), 5.7],
    ["la même, traversée par un fleuve", terre(15, 1, { biome: "grassland", river: true }), 14.5],
  ])("%s", (_, lieu, attendu) => {
    expect(Math.abs(accueilDe(lieu) - attendu)).toBeLessThan(0.5);
  });

  it("garde l'ancien calcul, à l'identique, là où la pente n'est pas connue", () => {
    const avant = [0.3825, 0.258188, 0.277067, 0.4845, 0.733125, 0.605625, 0.70125, 0.430313, 0.541875, 0.157413, 0.033469, 0.009562, 0.646];
    expect(BIOMES.map((biome) => Number(fertiliteDe(lieuDe({ biome, climate: { precipitation: 30, elevation_m: 1_200 }, river: biome === "wetland" })).toFixed(6)))).toEqual(avant);
  });

  it("compare une terre à celle de son biome, sans rien changer là où la pente n'est pas connue", () => {
    expect(rendementDuLieu(plaine)).toBe(1);
    expect(rendementDuLieu(terre(40, 30))).toBe(0.5);
    expect(rendementDuLieu(terre(40, 1))).toBeGreaterThan(rendementDuLieu(terre(40, 17)));
  });
});
