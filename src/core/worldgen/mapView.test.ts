import { describe, expect, it } from "vitest";
import { mapViewOf, smoothPolyline, stateBorders, type MapView } from "./mapView";
import { azgaarToMapGeometry } from "./azgaar/geometry";
import { azgaarToAbstractWorld, zAzgaarExport } from "./azgaar/import";
import { petiteCarteDessinable } from "./azgaar/petiteCarte";

// La petite carte : six cellules carrées de 10 unités (4 km l'unité), deux rangées de trois.
// Villes : b-1 en (10, 10), b-2 en (40, 10), b-3 en (40, 40).
const carte = petiteCarteDessinable();
const world = azgaarToAbstractWorld(zAzgaarExport.parse(carte));
const geo = azgaarToMapGeometry(carte, world)!;

const connu = (siteIds: string[], radiusKm: number, stateIds: string[] = []): MapView =>
  mapViewOf(geo, world, { kind: "known", siteIds: new Set(siteIds), stateIds: new Set(stateIds), radiusKm });

describe("mapViewOf — tout (MJ)", () => {
  const vue = mapViewOf(geo, world, { kind: "all" });

  it("garde toutes les cellules, toutes les villes nommées et tous les États", () => {
    expect(vue.whole).toBe(true);
    expect(vue.cells.vertices).toHaveLength(6);
    expect(vue.sites.map((s) => s.name)).toEqual(["Hornver", "Ostral", "Gué-Salé"]);
    expect(vue.sites[0]).toMatchObject({ id: "b-1", entityId: null, x: 100, y: 100, zone: "capitale" });
    expect(vue.states.map((s) => s.name).sort()).toEqual(["Grania", "Vriia"]);
  });

  it("garde les côtes fermées, les rivières et les routes entières", () => {
    expect(vue.coasts.every((c) => c.closed)).toBe(true);
    expect(vue.rivers).toHaveLength(1);
    expect(vue.routes.map((r) => r.kind)).toEqual(["road", "trail", "sea"]);
  });
});

describe("mapViewOf — ce que sait le personnage", () => {
  it("n'envoie jamais une ville non découverte, ni son nom", () => {
    const vue = connu(["b-1"], 10);
    expect(vue.whole).toBe(false);
    expect(vue.sites.map((s) => s.id)).toEqual(["b-1"]);
    expect(JSON.stringify(vue)).not.toContain("Ostral");
    expect(JSON.stringify(vue)).not.toContain("Gué-Salé");
  });

  it("ne garde que les cellules dont le centre est à portée d'une ville connue, sommets renumérotés", () => {
    // b-1 en (10, 10) ; rayon 10 km = 2,5 unités : seule la cellule 0 (centre (5, 5), à 7,07 unités) est trop loin.
    expect(connu(["b-1"], 10).cells.vertices).toHaveLength(0);
    // Rayon 30 km = 7,5 unités : les cellules 0 (7,07) et 1 (7,07) et 3 (7,07) et 4 (7,07).
    const vue = connu(["b-1"], 30);
    expect(vue.cells.vertices).toHaveLength(4);
    const count = vue.vertices.length / 2;
    expect(vue.cells.vertices.flat().every((v) => v < count)).toBe(true);
    // Chaque sommet envoyé sert à une cellule ou une côte gardée.
    const used = new Set([...vue.cells.vertices.flat(), ...vue.coasts.flatMap((c) => c.vertices)]);
    expect(used.size).toBe(count);
  });

  it("coupe les côtes, rivières et routes au bord de ce qui est connu", () => {
    const vue = connu(["b-1"], 30);
    expect(vue.coasts.length).toBeGreaterThan(0);
    expect(vue.coasts.some((c) => !c.closed)).toBe(true);
    // La rivière passe par les cellules 2 et 5, hors de portée.
    expect(vue.rivers).toHaveLength(0);
    // Toute route gardée l'est seulement par ses points à portée.
    for (const r of vue.routes) for (let i = 0; i < r.points.length; i += 2) {
      expect(Math.hypot(r.points[i] / 10 - 10, r.points[i + 1] / 10 - 10) * 4).toBeLessThanOrEqual(30);
    }
  });

  it("donne la page d'une ville connue, pour y poser le groupe", () => {
    const vue = mapViewOf(geo, world, { kind: "known", siteIds: new Set(["b-1"]), stateIds: new Set(), radiusKm: 30 }, new Map([["b-1", "page-hornver"], ["b-2", "page-ostral"]]));
    expect(vue.sites).toEqual([expect.objectContaining({ id: "b-1", entityId: "page-hornver" })]);
    expect(JSON.stringify(vue)).not.toContain("page-ostral");
  });

  it("ne nomme que les États dont la faction est découverte", () => {
    expect(connu(["b-1"], 30).states).toEqual([]);
    expect(connu(["b-1"], 30, ["s-1"]).states).toEqual([{ id: "s-1", name: "Grania" }]);
  });

  it("sans ville connue, n'envoie rien de la carte", () => {
    const vue = connu([], 100);
    expect(vue.cells.vertices).toHaveLength(0);
    expect(vue.vertices).toHaveLength(0);
    expect(vue.coasts).toHaveLength(0);
    expect(vue.routes).toHaveLength(0);
  });
});

describe("stateBorders", () => {
  it("trace les arêtes entre deux cellules de terre d'États différents", () => {
    const vue = mapViewOf(geo, world, { kind: "all" });
    // Cellules de terre : 1 (s-1), 2 (s-1), 3 (s-2), 5 (aucun État). Seules 2 et 5 se touchent avec deux États
    // différents : l'arête y = 10, de x = 20 à 30 (sommets 6 et 7). 3 ne touche que la mer et le lac.
    const segments = stateBorders(vue);
    const key = (s: readonly number[]) => [s.slice(0, 2).join(","), s.slice(2).join(",")].sort().join("|");
    expect(segments.map(key)).toEqual(["200,100|300,100"]);
  });
});

describe("smoothPolyline", () => {
  it("adoucit une ligne ouverte en gardant ses extrémités", () => {
    const out = smoothPolyline([0, 0, 10, 0, 10, 10], false, 1);
    expect(out.slice(0, 2)).toEqual([0, 0]);
    expect(out.slice(-2)).toEqual([10, 10]);
    expect(out.length).toBeGreaterThan(6);
  });

  it("adoucit une boucle fermée sans extrémités fixes", () => {
    const out = smoothPolyline([0, 0, 10, 0, 10, 10, 0, 10], true, 1);
    expect(out).toHaveLength(16);
    expect(out.slice(0, 2)).toEqual([2.5, 0]);
  });
});

describe("mapViewOf — un présent libre (V4-266)", () => {
  // b-2 passe à l'État de b-1 ; b-3 est vide.
  const autre = world.sites.find((s) => s.id === "b-1")!.stateId;
  const libre = {
    ...world,
    presentLibre: true as const,
    sites: world.sites.map((s) => (s.id === "b-2" ? { ...s, stateId: autre } : s.id === "b-3" ? { ...s, stateId: null, settlement: { ...s.settlement, population: 0 } } : s)),
  };

  it("dessine les frontières de l'histoire, et une ville vide en ruine", () => {
    const vue = mapViewOf(geo, libre, { kind: "all" });
    expect(new Set(vue.cells.state.filter((e) => e !== null))).toEqual(new Set([autre]));
    expect(geo.cells.state.some((e) => e !== null && e !== autre)).toBe(true);
    expect(vue.sites.map((s) => s.id)).toEqual(["b-1", "b-2"]);
    expect(vue.ruines?.map((r) => r.name)).toEqual(["Gué-Salé"]);
  });

  it("ne montre au personnage que les ruines qu'il connaît", () => {
    const vue = (siteIds: string[]) => mapViewOf(geo, libre, { kind: "known", siteIds: new Set(siteIds), stateIds: new Set(), radiusKm: 100 });
    expect(vue(["b-1"]).ruines).toBeUndefined();
    expect(JSON.stringify(vue(["b-1"]))).not.toContain("Gué-Salé");
    expect(vue(["b-1", "b-3"]).ruines).toHaveLength(1);
  });
});
