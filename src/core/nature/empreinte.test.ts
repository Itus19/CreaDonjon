import { describe, expect, it } from "vitest";
import type { WorldSite } from "../worldgen/world";
import { MONDE_ESSAI } from "../worldgen/history/mondeEssai";
import { empreinteMagique, faitsMagiques, type FaitMagique } from "./empreinte";
import { sourcesNaturelles, type MondeMarque } from "./sourcesMagiques";
import { TEINTES } from "./teintes";

/** Une chaîne de villes à 60 km l'une de l'autre, sur des terres variées. */
function monde(seed: number, n = 80): MondeMarque {
  const biomes = ["grassland", "taiga", "wetland", "hot_desert", "temperate_deciduous_forest"] as const;
  const sites = Array.from({ length: n }, (_, i): WorldSite => ({
    id: `v-${i}`, name: `Ville ${i}`, stateId: null, cultureId: null, notable: false,
    settlement: { __v: 1, seed: i, population: 500, zone: "bourg", wealth: "modeste", biome: biomes[i % biomes.length]!, peoples: [], trades: [], climate: { mean_temp_c: 9, precipitation: 50, latitude: 48, elevation_m: (i % 7) * 300, coastal: i % 9 === 0 } },
  }));
  return { seed, sites, links: sites.slice(1).map((s, i) => ({ a: sites[i]!.id, b: s.id, distanceKm: 60, kind: "road" as const })) };
}
const GRAINES = Array.from({ length: 20 }, (_, i) => i * 7919 + 1);
const niveaux = (m: MondeMarque, faits: FaitMagique[], annee: number) => m.sites.map((s) => empreinteMagique(m, faits, s.id, annee).niveau);

/** Une contrée loin de toute source, pour lire un fait seul. */
function loinDesSources(m: MondeMarque): number {
  const sources = sourcesNaturelles(m).map((s) => Number(s.siteId.slice(2)));
  return m.sites.findIndex((_, i) => i > 3 && i < m.sites.length - 3 && sources.every((s) => Math.abs(s - i) > 3));
}

describe("V4-98 — les sources naturelles", () => {
  it("sur vingt graines, au moins une par monde, et moins d'une contrée sur dix à forte empreinte", () => {
    for (const seed of GRAINES) for (const m of [monde(seed), monde(seed, 8), { ...MONDE_ESSAI, seed }]) {
      expect(sourcesNaturelles(m).length).toBeGreaterThan(0);
      const lus = niveaux(m, [], 0);
      expect(lus.some((n) => n !== "none")).toBe(true);
      expect(lus.filter((n) => n === "strong").length / lus.length).toBeLessThan(0.1);
    }
  });

  it("des mondes d'autres graines ont d'autres sources, et toutes les teintes existent", () => {
    const tirages = GRAINES.map((g) => sourcesNaturelles(monde(g, 400)));
    expect(new Set(tirages.map((t) => JSON.stringify(t))).size).toBe(GRAINES.length);
    expect(new Set(tirages.flat().map((s) => s.teinte))).toEqual(new Set(TEINTES));
    expect(tirages.flat().some((s) => s.force === 3)).toBe(true);
  });

  it("un volcan attire la magie du feu", () => {
    const pres = GRAINES.filter((g) => sourcesNaturelles({ ...monde(g, 20), volcanoes: [{ id: "m", name: "Mont", siteIds: ["v-3"] }] }).some((s) => s.siteId === "v-3" && s.teinte === "fire")).length;
    expect(pres).toBeGreaterThan(GRAINES.length / 20);
  });

  it("deux sources ne sont jamais voisines, et l'ordre des villes n'y change rien", () => {
    for (const seed of GRAINES) {
      const m = monde(seed, 400);
      const rangs = sourcesNaturelles(m).map((s) => Number(s.siteId.slice(2))).sort((a, b) => a - b);
      rangs.slice(1).forEach((r, i) => expect(r - rangs[i]!).toBeGreaterThan(1));
      expect(sourcesNaturelles({ ...m, sites: [...m.sites].reverse() })).toEqual(sourcesNaturelles(m));
    }
  });
});

describe("V4-98 — les faits de l'histoire", () => {
  const m = monde(5);
  const i = loinDesSources(m);
  const ici = `v-${i}`;
  const lire = (faits: FaitMagique[], site: number, annee: number) => empreinteMagique(m, faits, `v-${site}`, annee);

  it("une guerre de mages marque nettement sa contrée, faiblement les voisines, et s'efface en trois siècles", () => {
    const guerre: FaitMagique[] = [{ siteId: ici, teinte: "fire", genre: "mage_war", debut: 495, fin: 500 }];
    expect(lire(guerre, i, 494).niveau).toBe("none");
    expect(lire(guerre, i, 500)).toEqual({ niveau: "marked", teinte: "fire", origine: "mage_war", voisine: false });
    for (const v of [i - 1, i + 1]) expect(lire(guerre, v, 500)).toEqual({ niveau: "faint", teinte: "fire", origine: "mage_war", voisine: true });
    expect(lire(guerre, i + 2, 500).niveau).toBe("none");
    expect(lire(guerre, i, 600).niveau).toBe("faint");
    for (const v of [i - 1, i, i + 1]) expect(lire(guerre, v, 800).niveau).toBe("none");
  });

  it("une puissance installée marque en décennies, et sa marque lui survit", () => {
    const dragon: FaitMagique[] = [{ siteId: ici, teinte: "cold", genre: "power", debut: 500, fin: 620 }];
    expect([505, 520, 560, 600, 620, 700, 800, 950].map((a) => lire(dragon, i, a).niveau)).toEqual(["none", "faint", "marked", "strong", "strong", "marked", "faint", "none"]);
  });

  it("un artefact magique resté des siècles laisse une marque faible, qui ne déborde pas ; un objet ordinaire, aucune (V4-51)", () => {
    // La nature d'un artefact se tire d'après son identité : on prend un monde où celui-ci a une magie, et un où il n'en a pas.
    const de = (graine: number) => faitsMagiques(graine, { artefacts: [[1, "Relique d'Aude", ici, 300, null, null]] });
    const graines = Array.from({ length: 60 }, (_, k) => k);
    expect(graines.some((g) => de(g).length === 0)).toBe(true);
    const faits = de(graines.find((g) => de(g).length > 0)!);
    expect(["life", "light"]).toContain(faits[0]!.teinte);
    expect(lire(faits, i, 320).niveau).toBe("none");
    expect(lire(faits, i, 700)).toMatchObject({ niveau: "faint", origine: "artefact" });
    expect(lire(faits, i + 1, 700).niveau).toBe("none");
  });

  it("la marque la plus forte donne la teinte ; la mer et la distance n'en laissent rien passer", () => {
    const faits: FaitMagique[] = [{ siteId: ici, teinte: "life", genre: "artefact", debut: 0, fin: null }, { siteId: ici, teinte: "death", genre: "magic_disaster", debut: 500, fin: 500 }];
    expect(lire(faits, i, 500)).toMatchObject({ niveau: "strong", teinte: "death" });
    expect(lire(faits, i, 900)).toMatchObject({ niveau: "faint", teinte: "life" });
    for (const change of [{ kind: "sea" as const }, { distanceKm: 300 }]) {
      const isole = { ...m, links: m.links.map((l) => ({ ...l, ...change })) };
      // D'autres liens, d'autres sources : seules les marques de l'histoire comptent ici.
      expect(empreinteMagique(isole, faits, `v-${i + 1}`, 500).origine).not.toBe("magic_disaster");
    }
  });

  it("même monde, même date : même empreinte et même teinte", () => {
    const faits: FaitMagique[] = [{ siteId: ici, teinte: "mind", genre: "marked_place", debut: 100, fin: null }];
    const tout = () => m.sites.map((s) => empreinteMagique(monde(5), faits, s.id, 300));
    expect(tout()).toEqual(tout());
    expect(empreinteMagique(m, faits, "ailleurs", 300).niveau).toBe("none");
  });
});
