import { describe, expect, it } from "vitest";
import { chanceDeRessource, fertiliteDe, fragiliteDe, lieuDe, metiersDe, natureDeRuine, RESSOURCES, ressourcesDe } from "./milieu";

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
