import { describe, expect, it } from "vitest";
import { effetsMeteo, obscurite, positionDuGroupe } from "./calques";
import type { SceneWeatherView } from "@/lib/solo/types";

const temps = (o: Partial<SceneWeatherView>): SceneWeatherView => ({
  sky: "clear",
  precipitation: "none",
  wind: "calm",
  fog: false,
  temperatureC: 12,
  season: "spring",
  exposure: "outdoor",
  ...o,
});

describe("obscurite", () => {
  it("plein jour à midi, nuit noire à minuit, crépuscule entre deux", () => {
    expect(obscurite(12, 0)).toBe(0);
    expect(obscurite(0, 0)).toBe(1);
    expect(obscurite(23, 30)).toBe(1);
    expect(obscurite(20, 15)).toBeCloseTo(0.5);
    expect(obscurite(5, 45)).toBeCloseTo(0.5);
    expect(obscurite(6, 30)).toBe(0);
  });
});

describe("effetsMeteo", () => {
  it("rien sans météo, ni par temps clair", () => {
    expect(effetsMeteo(null)).toEqual({ nuages: 0, pluie: 0, neige: 0, brume: false });
    expect(effetsMeteo(temps({}))).toEqual({ nuages: 0, pluie: 0, neige: 0, brume: false });
  });

  it("les nuages suivent le ciel, la pluie et la neige suivent les précipitations", () => {
    expect(effetsMeteo(temps({ sky: "overcast", precipitation: "rain" }))).toMatchObject({ nuages: 0.55, pluie: 14, neige: 0 });
    expect(effetsMeteo(temps({ sky: "cloudy", precipitation: "snow" }))).toMatchObject({ pluie: 0, neige: 14 });
    expect(effetsMeteo(temps({ precipitation: "sleet" }))).toMatchObject({ pluie: 10, neige: 6 });
    expect(effetsMeteo(temps({ fog: true })).brume).toBe(true);
  });

  it("un orage assombrit les nuages, sans dépasser 0,7", () => {
    expect(effetsMeteo(temps({ sky: "overcast", precipitation: "thunderstorm" })).nuages).toBe(0.7);
  });
});

describe("positionDuGroupe", () => {
  const sites = [{ id: "b-1", entityId: "page-1", name: "Hornver", x: 1000, y: 500, zone: "capitale" as const }];

  it("pose le groupe sur la ville dont la page est le lieu de la scène, en unités de la carte", () => {
    expect(positionDuGroupe({ sites }, "page-1")).toEqual({ x: 100, y: 50 });
  });

  it("sinon sur la ville qui porte le nom du lieu englobant (une auberge dans sa ville)", () => {
    expect(positionDuGroupe({ sites }, "auberge", "Hornver")).toEqual({ x: 100, y: 50 });
  });

  it("aucune position si le lieu n'est pas une ville connue de la carte", () => {
    expect(positionDuGroupe({ sites }, "auberge")).toBeNull();
    expect(positionDuGroupe({ sites }, null)).toBeNull();
  });
});
