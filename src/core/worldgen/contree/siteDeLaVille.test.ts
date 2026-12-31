import { describe, expect, it } from "vitest";
import { ecartDeDirection } from "../ville/site";
import { contreeDuDepart } from "./campagne";
import { mondeDEssai } from "./essai";
import { siteDeLaVille, siteDeLHabitat, sitesDesVilles } from "./siteDeLaVille";

/** V5-13 — ce que la carte rend à la ville : sa mer, son fleuve, ses voies. */
const { monde, geo, aIndexer } = mondeDEssai();

describe("siteDeLaVille", () => {
  it("lit les voies de la carte, la grand-route d'abord, et le fleuve qui passe chez elle", () => {
    const site = siteDeLaVille(geo, monde, aIndexer.links, "b-1")!;
    // Hornver : la route de l'est, le sentier du sud ; la mer et le fleuve sont chez d'autres.
    expect(site.sea).toBeUndefined();
    expect(site.river).toBeUndefined();
    expect(site.roads.length).toBe(2);
    expect(ecartDeDirection(site.roads[0]!, 90)).toBeLessThan(40);
    expect(ecartDeDirection(site.roads[1]!, 180)).toBeLessThan(60);
  });

  it("un fleuve entre d'un côté et sort de l'autre", () => {
    const surLeFleuve = { ...geo, rivers: [{ cells: [1, 5, 9], width: 1.1 }] };
    const { river } = siteDeLaVille(surLeFleuve, monde, aIndexer.links, "b-1")!;
    expect([ecartDeDirection(river!.from, 0) < 1, ecartDeDirection(river!.to, 180) < 1]).toEqual([true, true]);
    expect(river!.width).toBeGreaterThan(10);
  });

  it("un port regarde la mer la plus proche", () => {
    const sites = aIndexer.sites.map((s) => (s.id === "b-1" ? { ...s, settlement: { ...s.settlement, townFeatures: { port: true } } } : s));
    // La cellule 4, sous la mer de la cellule 0.
    const g = { ...geo, sites: geo.sites.map((s) => (s.id === "b-1" ? { ...s, x: 50, y: 110 } : s)) };
    const site = sitesDesVilles(g, { ...aIndexer, sites, links: aIndexer.links as never }, ["b-1", "inconnue"]);
    expect([...site.keys()]).toEqual(["b-1"]);
    expect(ecartDeDirection(site.get("b-1")!.sea!, 0)).toBeLessThan(30);
  });

  it("le site d'un village vient des cases qui l'entourent", () => {
    const contree = contreeDuDepart(monde, "b-1")!;
    const sites = contree.habitats.map((h) => siteDeLHabitat(contree, h));
    expect(sites.length).toBeGreaterThan(3);
    expect(sites.some((s) => s.roads.length > 0)).toBe(true);
    expect(siteDeLHabitat(contree, contree.habitats[0]!)).toEqual(sites[0]);
  });
});
