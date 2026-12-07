import { describe, expect, it } from "vitest";
import { azgaarToAbstractWorld, zAzgaarExport } from "../worldgen/azgaar/import";
import { petiteCarte } from "../worldgen/azgaar/petiteCarte";
import type { AbstractWorld } from "../worldgen/world";
import { itineraire, terrainDuLien } from "./itineraire";
import { dominantTerrain, terrainOfCell } from "./terrain";
import { extendedTravelDc, kmDuJour, kmParHeure, rythmeTenu } from "./vitesse";

const carte = () => azgaarToAbstractWorld(zAzgaarExport.parse(petiteCarte()));
const aPied = { rythme: "normal" as const, moyen: "pied" as const, mer: true };

describe("terrain de voyage (SRD 5.2.1, Travel Terrain)", () => {
  it("l'altitude fait la colline puis la montagne", () => {
    expect(terrainOfCell("grassland", 30)).toBe("grassland");
    expect(terrainOfCell("grassland", 55)).toBe("hill");
    expect(terrainOfCell("taiga", 80)).toBe("mountain");
    expect(terrainOfCell("wetland", undefined)).toBe("swamp");
  });

  it("un col sur un quart du chemin ralentit tout le tronçon", () => {
    expect(dominantTerrain(["grassland", "grassland", "grassland", "mountain"])).toBe("mountain");
    expect(dominantTerrain(["grassland", "grassland", "grassland", "grassland", "forest"])).toBe("grassland");
    expect(dominantTerrain([])).toBeNull();
  });
});

describe("rythme et vitesses", () => {
  it("la montagne impose le rythme lent, une route le relève d'un cran", () => {
    expect(rythmeTenu("fast", "mountain", false)).toBe("slow");
    expect(rythmeTenu("fast", "mountain", true)).toBe("normal");
    expect(rythmeTenu("fast", "grassland", false)).toBe("fast");
    expect(rythmeTenu("slow", "grassland", true)).toBe("slow");
  });

  it("24 milles par jour au rythme normal ; une monture ajoute une heure de distance", () => {
    expect(kmDuJour("normal", "pied")).toBeCloseTo(24 * 1.609);
    expect(kmDuJour("normal", "monture")).toBeCloseTo(kmDuJour("normal", "pied") + kmParHeure("normal"));
    expect(kmDuJour("normal", "charrette")).toBeCloseTo(kmDuJour("normal", "pied"));
  });

  it("voyage prolongé : DD 10 + heures au-delà de 8", () => {
    expect(extendedTravelDc(8)).toBeNull();
    expect(extendedTravelDc(9)).toBe(11);
    expect(extendedTravelDc(11)).toBe(13);
  });
});

describe("itinéraire", () => {
  it("la carte importée garde chaque genre de lien et son terrain", () => {
    const world = carte();
    expect(world.travelLinks?.map((l) => `${l.a}-${l.b}-${l.kind}`)).toEqual(["b-1-b-2-road", "b-1-b-2-sea", "b-2-b-3-trail"]);
    expect(world.travelLinks?.find((l) => l.kind === "road")?.terrain).toBe("forest");
    expect(world.travelLinks?.find((l) => l.kind === "sea")?.terrain).toBeUndefined();
  });

  it("passe par la ville du milieu et additionne les distances", () => {
    const it = itineraire(carte(), "b-1", "b-3", { ...aPied, mer: false });
    expect(it.ok).toBe(true);
    if (!it.ok) return;
    expect(it.troncons.map((t) => t.to)).toEqual(["b-2", "b-3"]);
    expect(it.km).toBe(240);
    expect(it.heuresDeMer).toBe(0);
  });

  it("préfère la mer quand le navire arrive plus tôt que la marche", () => {
    const it = itineraire(carte(), "b-1", "b-2", aPied);
    expect(it.ok && it.troncons[0].kind).toBe("sea");
    const sansMer = itineraire(carte(), "b-1", "b-2", { ...aPied, mer: false });
    expect(sansMer.ok && sansMer.troncons[0].kind).toBe("road");
  });

  it("refuse une ville sans lien, inconnue, ou le lieu même", () => {
    const world: AbstractWorld = { ...carte() };
    world.travelLinks = world.travelLinks?.filter((l) => l.b !== "b-3");
    expect(itineraire(world, "b-1", "b-3", aPied)).toEqual({ ok: false, raison: "hors_reseau" });
    expect(itineraire(world, "b-1", "b-9", aPied)).toEqual({ ok: false, raison: "lieu_inconnu" });
    expect(itineraire(world, "b-1", "b-1", aPied)).toEqual({ ok: false, raison: "meme_lieu" });
  });

  it("une carte d'avant le voyage suit ses liens et déduit le terrain des biomes", () => {
    const world: AbstractWorld = { ...carte(), travelLinks: undefined };
    const it = itineraire(world, "b-2", "b-3", aPied);
    expect(it.ok).toBe(true);
    // Ostral est en prairie, Gué-Salé au marais : le plus lent l'emporte.
    expect(terrainDuLien(world, world.links[1])).toBe("swamp");
  });
});
