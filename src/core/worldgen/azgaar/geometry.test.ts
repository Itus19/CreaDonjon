import { describe, expect, it } from "vitest";
import { azgaarToMapGeometry } from "./geometry";
import { azgaarToAbstractWorld, zAzgaarExport } from "./import";
import { petiteCarte, petiteCarteDessinable } from "./petiteCarte";
import { zMapGeometryBlockData } from "../../schemas/blocks/mapGeometry";

const monde = (carte: unknown) => azgaarToAbstractWorld(zAzgaarExport.parse(carte));

describe("azgaarToMapGeometry", () => {
  it("tire de la carte une géométrie valide", () => {
    const carte = petiteCarteDessinable();
    const geo = azgaarToMapGeometry(carte, monde(carte));
    expect(geo).not.toBeNull();
    expect(() => zMapGeometryBlockData.parse(geo)).not.toThrow();
    expect(geo).toMatchObject({ width: 100, height: 100, kmPerUnit: 4 });
  });

  it("garde les coordonnées en dixièmes d'unité, en entiers", () => {
    const geo = azgaarToMapGeometry(petiteCarteDessinable(), monde(petiteCarteDessinable()))!;
    expect(geo.vertices.slice(0, 4)).toEqual([0, 0, 100, 0]);
    expect(geo.cells.center.slice(0, 2)).toEqual([50, 50]);
    expect(geo.vertices.every(Number.isInteger) && geo.cells.center.every(Number.isInteger)).toBe(true);
  });

  it("dit pour chaque cellule sa hauteur, son biome, son État et son eau", () => {
    const geo = azgaarToMapGeometry(petiteCarteDessinable(), monde(petiteCarteDessinable()))!;
    expect(geo.cells.vertices[4]).toEqual([5, 6, 10, 9]);
    expect(geo.cells.height).toEqual([5, 30, 35, 40, 18, 50]);
    expect(geo.cells.biome).toEqual([0, 6, 6, 4, 12, 6]);
    // L'État 3 est supprimé dans la carte : sa cellule n'appartient à personne.
    expect(geo.cells.state).toEqual([null, "s-1", "s-1", "s-2", null, null]);
    expect(geo.cells.water).toEqual([1, 0, 0, 0, 2, 0]);
  });

  it("garde les rivières sans leur sortie de carte, et écarte celles d'une seule cellule", () => {
    const geo = azgaarToMapGeometry(petiteCarteDessinable(), monde(petiteCarteDessinable()))!;
    expect(geo.rivers).toHaveLength(1);
    expect(geo.rivers[0].cells).toEqual([2, 5]);
    expect(geo.rivers[0].width).toBeGreaterThan(0);
  });

  it("garde les routes par genre, les côtes et les lacs, et la position des villes vivantes", () => {
    const geo = azgaarToMapGeometry(petiteCarteDessinable(), monde(petiteCarteDessinable()))!;
    expect(geo.routes.map((r) => r.kind)).toEqual(["road", "trail", "sea"]);
    expect(geo.routes[0].points).toEqual([100, 100, 250, 100, 400, 100]);
    expect(geo.coasts).toEqual([
      { kind: "land", vertices: [1, 3, 11, 9, 10, 6, 5] },
      { kind: "lake", vertices: [5, 6, 10, 9] },
    ]);
    expect(geo.sites).toEqual([
      { id: "b-1", x: 100, y: 100 },
      { id: "b-2", x: 400, y: 100 },
      { id: "b-3", x: 400, y: 400 },
    ]);
  });

  it("donne la même géométrie pour la même carte", () => {
    const a = azgaarToMapGeometry(petiteCarteDessinable(), monde(petiteCarteDessinable()));
    const b = azgaarToMapGeometry(petiteCarteDessinable(), monde(petiteCarteDessinable()));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("rend null, sans erreur, pour une carte sans de quoi la dessiner", () => {
    expect(azgaarToMapGeometry(petiteCarte(), monde(petiteCarte()))).toBeNull();
  });
});
