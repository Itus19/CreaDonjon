import { describe, expect, it } from "vitest";
import { zAbstractWorld, type AbstractWorld } from "../world";
import { languesDuMonde } from "../langue";
import { ecartsDuPresent } from "../history/sim/coherence/present";
import { runSimulation } from "../history/sim/pas";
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
    expect(notre.geometrie.routes).toHaveLength(notre.world.links.length);
  });

  it("donne à chaque emplacement le peuple, l'État et la foi de sa cellule, et à chaque État une capitale à lui", () => {
    const parId = new Map(notre.world.sites.map((s) => [s.id, s]));
    for (const s of notre.world.sites) {
      const ouest = Number(s.id.slice(2)) % 14 < 7;
      expect(s).toMatchObject({ stateId: ouest ? "s-1" : "s-2", cultureId: ouest ? "c-1" : "c-2", religionId: "r-1" });
    }
    expect(notre.world.states).toHaveLength(2);
    for (const e of notre.world.states) expect(parId.get(e.capitalSiteId)).toMatchObject({ stateId: e.id, notable: true, settlement: { zone: "capitale" } });
    expect(parId.has(notre.world.religions![0]!.centerSiteId!)).toBe(true);
    expect(notre.world.volcanoes![0]!.siteIds.every((id) => parId.has(id))).toBe(true);
  });

  it("nomme dans la langue du peuple : les deux moitiés du monde ne sonnent pas pareil", () => {
    const langues = languesDuMonde(notre.world);
    expect(langues.get("c-1")).not.toEqual(langues.get("c-2"));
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
