import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "../worldgen/history/mondeEssai";
import type { WorldLink, WorldSite } from "../worldgen/world";
import { compositionDeRencontre } from "../voyage/rencontre";
import { climateOf, DEFAULT_WORLD_CLIMATE } from "../weather/climate";
import { BIOMES } from "../worldgen/biomes";
import type { InventoryBlockData } from "../schemas/blocks/inventory";
import { betesDeLaRoute, phraseDesTraces, vitIci } from "./betes";
import { valeurDesRestes } from "./betesAlterees";
import { ANIMALS } from "./catalogue";
import {
  ajouterUnFossile, apprendreDesOs, fouiller, gesteSurLesOs, legendesDesOs, nommerLesOs, noterLeSite, osADire, PHRASE_SANS_OS, raconterLesOs, siteDeFossilesIci, sitesDeFossiles, siteVu,
} from "./fossiles";
import { viseeDeRecolte } from "./lexique";
import type { Contree } from "./reserve";
import { avecSesBetesPerdues, rumeursDesTerresPerdues, terresPerdues, type MondeDesOs } from "./terresPerdues";
import { traqueEcrite } from "./traque";

/** V4-101 — les terres perdues, les os de pierre et ce qu'on en raconte. */
const site = (id: string, population: number, elevation_m: number, plus: { coastal?: boolean; river?: boolean } = {}): WorldSite =>
  ({ id, name: `Ville ${id}`, stateId: null, cultureId: `c-${id}`, notable: false, ...(plus.river ? { river: true } : {}), settlement: { __v: 1, seed: 1, population, zone: "bourg", wealth: "modeste", biome: "temperate_deciduous_forest", climate: { elevation_m, coastal: plus.coastal === true }, peoples: [], trades: [] } }) as unknown as WorldSite;
const lien = (a: string, b: string, kind: WorldLink["kind"] = "road", distanceKm = 40): WorldLink => ({ a, b, kind, distanceKm });
/** Une chaîne de vingt villes, avec une île, une vallée au bout d'un sentier et un plateau. */
const PLAINE = Array.from({ length: 20 }, (_, i) => site(`p${String(i).padStart(2, "0")}`, 4_000, i % 4 === 0 ? 900 : 100, { river: i % 5 === 0, coastal: i % 7 === 0 }));
const monde = (seed: number): MondeDesOs => ({
  seed,
  sites: [...PLAINE, site("ile", 400, 50, { coastal: true }), site("val", 300, 1_200), site("haut", 200, 3_200)],
  links: [...PLAINE.slice(1).map((s, i) => lien(PLAINE[i]!.id, s.id)), lien("p00", "ile", "sea"), lien("p04", "val", "trail"), lien("p08", "haut", "trail")],
});
const GRAINES = Array.from({ length: 20 }, (_, i) => i + 1);
const DINOSAURES = ANIMALS.filter((a) => a.habitats?.includes("lost_lands"));
const contree = (id: string, biome: Contree["biome"] = "temperate_deciduous_forest"): Contree => ({ id, biome, relief: ["hill"], population: 0, climat: climateOf({ biome }, DEFAULT_WORLD_CLIMATE), graineMeteo: 9, perteDeLAnnee: 0 });

describe("les terres perdues", () => {
  it("sur vingt graines, certains mondes en ont et d'autres non, toujours dans un pays isolé", () => {
    const nombres = GRAINES.map((g) => terresPerdues(monde(g)));
    expect(nombres.some((t) => t.length === 0)).toBe(true);
    expect(nombres.some((t) => t.length === 1)).toBe(true);
    expect(nombres.every((t) => t.length <= 2 && t.every((x) => ["ile", "val", "haut"].includes(x.siteId)))).toBe(true);
    const genres = new Map(nombres.flat().map((t) => [t.siteId, t.genre]));
    for (const [id, genre] of genres) expect(genre).toBe({ ile: "island", val: "closed_valley", haut: "plateau" }[id]);
    expect(terresPerdues(monde(3))).toEqual(terresPerdues(monde(3)));
  });

  it("aucun dinosaure ne vit, ne laisse de traces ni ne surgit hors d'elles", () => {
    const cles = new Set(DINOSAURES.map((a) => a.key));
    expect(cles.size).toBe(7);
    for (const biome of BIOMES) {
      expect(DINOSAURES.filter((a) => vitIci(a, contree("p01", biome))), biome).toEqual([]);
      expect(betesDeLaRoute(contree("p01", biome)).filter((b) => cles.has(b.espece ?? "")), biome).toEqual([]);
    }
    const g = GRAINES.find((x) => terresPerdues(monde(x)).length > 0)!;
    const perdue = terresPerdues(monde(g))[0]!.siteId;
    expect(avecSesBetesPerdues(contree("p01"), monde(g)).perdue).toBeUndefined();
    const la = avecSesBetesPerdues(contree(perdue), monde(g));
    expect(la.perdue).toBe(true);
    const surgies = Array.from({ length: 200 }, (_, seed) => compositionDeRencontre({ genre: "bete", betes: betesDeLaRoute(la), levels: [10], danger: "normal", seed, table: [{ level: 10, low: 4_000, moderate: 5_000, high: 6_000 }] })[0]!.key);
    const part = surgies.filter((k) => cles.has(k)).length;
    expect(part).toBeGreaterThan(60);
    expect(part).toBeLessThan(200);
    expect(new Set(surgies)).toContain("tyrannosaurus-rex");
    expect(Array.from({ length: 200 }, (_, s) => phraseDesTraces(la, s)).some((p) => p?.includes("tyrannosaure"))).toBe(true);
  });
});

describe("les sites de fossiles", () => {
  it("chaque monde en a quelques-uns, d'après le relief, jamais dans une terre perdue", () => {
    for (const g of GRAINES) {
      const m = monde(g);
      const sites = sitesDeFossiles(m);
      expect(sites.length).toBeGreaterThanOrEqual(2);
      for (const s of sites) {
        const ville = m.sites.find((x) => x.id === s.siteId)!;
        const { climate } = ville.settlement;
        if (s.lieu === "cliff") expect(climate?.coastal).toBe(true);
        if (s.lieu === "quarry") expect(climate?.elevation_m).toBeGreaterThanOrEqual(900);
        if (s.lieu === "riverbank") expect(ville.river).toBe(true);
        expect(terresPerdues(m).some((t) => t.siteId === s.siteId)).toBe(false);
      }
    }
    // Une carte sans altitude ni fleuve en garde deux tout de même.
    expect(sitesDeFossiles(MONDE_ESSAI)).toHaveLength(2);
  });

  it("un site voisin d'une ville donne une légende à son peuple ; une ville lointaine n'en sait rien", () => {
    const m = monde(5);
    const s = sitesDeFossiles(m)[0]!;
    const voisine = m.links.find((l) => l.kind !== "sea" && (l.a === s.siteId || l.b === s.siteId))!;
    const autre = voisine.a === s.siteId ? voisine.b : voisine.a;
    const l = legendesDesOs(m, autre).find((x) => x.siteId === s.siteId)!;
    expect(["dragon", "giant"]).toContain(l.explication);
    expect(l).toEqual(legendesDesOs(m, autre).find((x) => x.siteId === s.siteId));
    const pres = new Set(sitesDeFossiles(m).flatMap((x) => [x.siteId, ...m.links.filter((k) => k.kind !== "sea" && (k.a === x.siteId || k.b === x.siteId)).flatMap((k) => [k.a, k.b])]));
    const loin = m.sites.find((x) => !pres.has(x.id) && rumeursDesTerresPerdues(m, x.id).length === 0)!;
    expect(raconterLesOs(m, loin.id, "Mira")).toEqual({ fait: "Mira ne connaît aucune vieille histoire d'os ni de géants dans le pays.", sites: [], appris: [] });
    const r = raconterLesOs(m, autre, "Mira");
    expect(r.sites).toContain(s.siteId);
    expect(JSON.stringify(r)).not.toContain(s.espece);
    // D'un monde à l'autre, les deux explications et des noms de lieux existent.
    const toutes = GRAINES.flatMap((g) => monde(g).sites.flatMap((x) => legendesDesOs(monde(g), x.id)));
    expect(new Set(toutes.map((x) => x.explication)).size).toBe(2);
    expect(toutes.some((x) => x.nom)).toBe(true);
    expect(toutes.some((x) => !x.nom)).toBe(true);
  });
});

describe("fouiller et comprendre", () => {
  const S = { siteId: "p04", lieu: "quarry" as const, espece: "tyrannosaurus-rex", pieces: 2 };
  const base = { site: S, connu: undefined, total: 15, nature: () => 5, placeLb: null };
  it("les phrases, sans prendre celles des autres gestes", () => {
    expect(gesteSurLesOs("Je cherche des fossiles dans la falaise")).toBe("fouiller");
    expect(gesteSurLesOs("Je fouille la carrière à la recherche d'ossements anciens")).toBe("fouiller");
    expect(gesteSurLesOs("Je demande à l'aubergiste s'il connaît des légendes du pays")).toBe("demander");
    expect(gesteSurLesOs("J'étudie le crâne de pierre")).toBe("etudier");
    expect(gesteSurLesOs("Je montre l'os de pierre au sage")).toBe("montrer");
    for (const t of ["Je cherche quelqu'un qui achète des fossiles", "Je vends le crâne fossile", "Je fouille la pièce", "Je cherche des baies", "Je traque un cerf"]) expect(gesteSurLesOs(t), t).toBeNull();
    for (const t of ["Je cherche des fossiles dans la falaise", "Je fouille la carrière à la recherche d'ossements anciens"]) expect([viseeDeRecolte(t), traqueEcrite(t)], t).toEqual([null, null]);
  });

  it("un pays sans os et un jet raté répondent pareil ; savoir où creuser aide", () => {
    const rien = { fait: PHRASE_SANS_OS, fossile: null, trouve: false };
    expect(fouiller({ ...base, site: null, total: 30 })).toEqual(rien);
    expect(fouiller({ ...base, total: 14 })).toEqual(rien);
    expect(fouiller({ ...base, total: 10, connu: { contree: "p04", pris: 0 } }).fossile).toMatchObject({ kind: "fossil", size: "giant" });
    expect(fouiller({ ...base, total: 30, connu: { contree: "p04", pris: 2 } })).toEqual(rien);
  });

  it("l'espèce ne part qu'une fois comprise, et le prix ne la trahit pas", () => {
    const f = fouiller(base);
    expect(f.fossile).toEqual({ kind: "fossil", from: "p04", size: "giant" });
    expect(f.fait.toLowerCase()).not.toContain("tyranno");
    expect(fouiller({ ...base, nature: () => 15 }).fossile).toMatchObject({ species: "tyrannosaurus-rex" });
    expect(valeurDesRestes(f.fossile!)).toEqual({ valeurCp: 20_000, dd: 13 });
    const vide = { items: [], containers: [], currency: {} } as unknown as InventoryBlockData;
    const sac = ajouterUnFossile(ajouterUnFossile(vide, f.fossile!, "a"), f.fossile!, "b");
    expect(sac.items).toMatchObject([{ id: "a", qty: 2, label: "Crâne de pierre énorme", weight: { value: 150 } }]);
    expect(osADire(sac.items)).toHaveLength(1);
    const su = nommerLesOs(sac, "p04", "tyrannosaurus-rex");
    expect(su.items[0]).toMatchObject({ label: "Crâne fossile de tyrannosaure" });
    expect(osADire(su.items)).toEqual([]);
  });

  it("trop lourd, l'os reste là, et le site est su", () => {
    expect(fouiller({ ...base, placeLb: 100 })).toMatchObject({ fossile: null, trouve: true });
  });

  it("la page garde la légende et ce qu'on a compris ; la redite n'écrit rien", () => {
    const jour = { day: 3, date: null };
    const m = monde(5);
    const s = sitesDeFossiles(m)[0]!;
    const raconte = { ...raconterLesOs(m, s.siteId, "Mira").appris[0]!, ...jour };
    const un = apprendreDesOs([], raconte)!;
    expect(apprendreDesOs(un, raconte)).toBeNull();
    const deux = apprendreDesOs(un, { ...siteVu(raconte.country, { ...s, lieu: raconte.spot as "cliff" }, s.espece), ...jour })!;
    expect(deux).toHaveLength(1);
    expect(deux[0]).toMatchObject({ legend: raconte.legend, from: "Mira" });
    expect(deux[0]!.species).not.toBeNull();
    expect(noterLeSite(noterLeSite([], "a", 0), "a", 1)).toEqual([{ contree: "a", pris: 1 }]);
    expect(siteDeFossilesIci(m, s.siteId)).toEqual(s);
  });
});
