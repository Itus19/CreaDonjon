import { describe, expect, it } from "vitest";
import { zAbstractWorld, type AbstractWorld } from "../world";
import { languesDuMonde } from "../langue";
import { cleDEspeceDeLaLangue } from "../longevite";
import { ecartsDuPresent } from "../history/sim/coherence/present";
import { runSimulation } from "../history/sim/pas";
import { avecSesChemins } from "../cheminsDeLaCarte";
import { zAzgaarExport } from "./import";
import { mondeDeLaCarte } from "./mondeDeLaCarte";
import { avecNosEmplacements } from "./nosEmplacements";
import { carteDeTerres, petiteCarteDessinable } from "./petiteCarte";
import { azgaarFileToWorldExport } from "./toWorldExport";

/** V5-68 (specs/histoire-du-monde.md §35.11) — rien des villes d'Azgaar dans un monde généré. */
const json = carteDeTerres();
const lue = zAzgaarExport.parse(json);
const { world: deLaCarte, geometrie } = mondeDeLaCarte(json, lue);
const notre = avecNosEmplacements(lue, deLaCarte, geometrie!)!;

describe("avecNosEmplacements", () => {
  it("remplit un monde valide, où chaque ville a sa terre, sa région, son climat et un nom à elle", () => {
    expect(zAbstractWorld.safeParse({ ...notre.world, presentLibre: true, terreLibre: true }).error?.issues ?? []).toEqual([]);
    const { sites } = notre.world;
    expect(sites.length).toBeGreaterThan(5);
    expect(new Set(sites.map((s) => s.name)).size).toBe(sites.length);
    for (const s of sites) {
      expect(s.id).toMatch(/^e-\d+$/);
      expect(s.land!.terroir).toBeGreaterThan(0);
      expect(s.settlement.climate?.mean_temp_c).toBe(11);
      expect(notre.world.regions!.some((r) => r.id === s.regionId)).toBe(true);
    }
  });

  it("ne garde ni bourg, ni nom, ni route, ni emplacement libre de la carte", () => {
    const tout = JSON.stringify(notre);
    expect(JSON.stringify(deLaCarte)).toContain("Bourg-Azgaar");
    expect(tout).not.toContain("Bourg-Azgaar");
    expect(tout).not.toMatch(/"(b|h)-\d+"/);
    expect(notre.world.freeSites).toBeUndefined();
    // V5-18 : les chemins de terre se recalculent du relief ; seules les traversées se gardent.
    expect(notre.geometrie.routes.every((r) => r.kind === "sea")).toBe(true);
    expect(notre.geometrie.routes).toHaveLength(notre.world.links.filter((l) => l.kind === "sea").length);
    expect(avecSesChemins(notre.geometrie, { ...notre.world, terreLibre: true }).routes).toHaveLength(notre.world.links.length);
    for (const l of notre.world.links) expect(l.effortKm === undefined).toBe(l.kind === "sea");
  });

  it("part de rien : aucun État, aucune guerre, une foi populaire par peuple, née à son berceau (V5-81, §36)", () => {
    const { states, anchors, cultures, religions, sites } = notre.world;
    expect([states, anchors]).toEqual([[], []]);
    expect(cultures.length).toBeGreaterThanOrEqual(4);
    expect(new Set([...cultures, ...religions!].map((x) => x.name)).size).toBe(2 * cultures.length);
    const parId = new Map(sites.map((s) => [s.id, s]));
    cultures.forEach((c, k) => {
      expect(parId.get(c.cradleSiteId!)).toMatchObject({ cultureId: c.id, cradleEffortKm: 0, stateId: null });
      expect(religions![k]).toMatchObject({ kind: "folk", cultureId: c.id, centerSiteId: c.cradleSiteId });
      expect(religions![k]).not.toHaveProperty("deity");
    });
    for (const s of sites) expect(s.religionId).toBe(religions!.find((r) => r.cultureId === s.cultureId)!.id);
    expect(notre.world.volcanoes![0]!.siteIds.every((id) => parId.has(id))).toBe(true);
    expect(notre.geometrie.cells.state.every((e) => e === null)).toBe(true);
  });

  it("ne lit rien de la société de la carte : une autre société sur la même terre donne le même monde", () => {
    const autre = structuredClone(json);
    for (const b of autre.pack.burgs) if (b !== 0) Object.assign(b, { name: "Autre", population: 99, state: 1, culture: 2, capital: 0 });
    for (const c of autre.pack.cultures) Object.assign(c, { name: `Peuple ${c.i}`, base: "b" });
    for (const s of autre.pack.states) Object.assign(s, { name: `Pays ${s.i}` });
    for (const r of autre.pack.religions) Object.assign(r, { name: `Culte ${r.i}`, type: "Organized", center: 30 });
    for (const c of autre.pack.cells) if (c.state) Object.assign(c, { state: 2, culture: 1, religion: 0, pop: 7 });
    autre.pack.routes = [];
    const relue = zAzgaarExport.parse(autre);
    const m = mondeDeLaCarte(autre, relue);
    expect(avecNosEmplacements(relue, m.world, m.geometrie!)).toEqual(notre);
  });

  it("donne à chaque peuple sa langue, prise dans les bases de noms, et sa parenté", () => {
    const langues = languesDuMonde(notre.world);
    const ids = notre.world.cultures.map((c) => c.id);
    expect(langues.get(ids[0]!)).not.toEqual(langues.get(ids[1]!));
    // Tout près les uns des autres : ils descendent du premier.
    expect(notre.world.cultures[0]!.parentId).toBeUndefined();
    for (const c of notre.world.cultures.slice(1)) expect(ids).toContain(c.parentId);
  });

  it("montre à l'écran ces peuples-là, du plus étendu au moins étendu, avec l'espèce que dit leur langue", () => {
    expect(notre.peuples.map((p) => p.id).sort()).toEqual(notre.world.cultures.map((c) => c.id).sort());
    expect(notre.peuples.reduce((n, p) => n + p.villes, 0)).toBe(notre.world.sites.length);
    expect([...notre.peuples].sort((a, b) => b.villes - a.villes).map((p) => p.villes)).toEqual(notre.peuples.map((p) => p.villes));
    const elfe = { ...lue, nameBases: [{ name: "Elven", id: "a", b: "Aelinor,Thalasse,Eldarin,Silvanel" }] };
    expect(new Set(avecNosEmplacements(elfe, deLaCarte, geometrie!)!.peuples.map((p) => p.proposee))).toEqual(new Set([cleDEspeceDeLaLangue("Elven")]));
  });

  it("rend les mêmes emplacements pour la même carte, et rien pour une carte sans climat", () => {
    expect(avecNosEmplacements(lue, deLaCarte, geometrie!)).toEqual(notre);
    const sans = petiteCarteDessinable();
    const m = mondeDeLaCarte(sans, zAzgaarExport.parse(sans));
    expect(avecNosEmplacements(zAzgaarExport.parse(sans), m.world, m.geometrie!)).toBeNull();
  });
});

describe("une carte générée devenue un monde (V5-68)", () => {
  const blocDe = (e: ReturnType<typeof azgaarFileToWorldExport>, type: string) => e.data.blocks.find((b) => b.blockType === type)!.data as Record<string, unknown>;

  it("a nos villes et leur dessin quand son histoire aboutit, celles de la carte sinon, jamais un mélange", () => {
    const e = azgaarFileToWorldExport(json, { presentLibre: true });
    const { world } = blocDe(e, "generated_world") as { world: AbstractWorld };
    const nous = e.summary.present?.source === "histoire";
    expect(world.terreLibre).toBe(nous ? true : undefined);
    const dessin = blocDe(e, "map_geometry") as { sites: { id: string }[] };
    for (const s of [...world.sites, ...dessin.sites]) expect(s.id).toMatch(nous ? /^e-/ : /^b-|^h-/);
  });

  it("donne aux peuples de la carte les espèces choisies pour les nôtres, quand elle reprend la main", () => {
    const naine = { key: "dwarf", name: "Nain", lifespan: 350, adult: 50 };
    const e = azgaarFileToWorldExport(json, { presentLibre: true, especes: Object.fromEntries(notre.peuples.map((p) => [p.id, naine])) });
    const { world } = blocDe(e, "generated_world") as { world: AbstractWorld };
    expect(world.cultures.length).toBeGreaterThan(0);
    for (const c of world.cultures) expect(c.species?.key).toBe("dwarf");
  });

  it("laisse une carte importée avec ses villes", () => {
    const { world } = blocDe(azgaarFileToWorldExport(json), "generated_world") as { world: AbstractWorld };
    expect(world.terreLibre).toBeUndefined();
    expect(world.sites.map((s) => s.name)).toContain("Bourg-Azgaar-0");
  });

  it("se simule jusqu'au bout", () => {
    const monde: AbstractWorld = { ...notre.world, presentLibre: true, terreLibre: true };
    const sim = runSimulation(monde, { years: 300 });
    expect(ecartsDuPresent({ world: monde, sim })).not.toContain("present_sans_cause");
    expect(sim.state.sites.filter((s) => s.founded).length).toBeGreaterThan(3);
  });
});
