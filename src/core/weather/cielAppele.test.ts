import { describe, expect, it } from "vitest";
import { cielIci, sousLeCiel } from "./cielAppele";
import type { Weather } from "./weather";

const beau = { sky: "clear", precipitation: "none", fog: false, wind: "breeze", temperatureC: 12 } as unknown as Weather;

describe("le ciel appelé (V5-40)", () => {
  it("dégage, couvre, embrume ou fait éclater l'orage, sans toucher à la température", () => {
    expect(sousLeCiel(beau, "storm")).toMatchObject({ precipitation: "thunderstorm", wind: "gale", temperatureC: 12 });
    expect(sousLeCiel(beau, "fog")).toMatchObject({ fog: true, wind: "calm" });
    expect(sousLeCiel(sousLeCiel(beau, "rain"), "clear")).toMatchObject({ sky: "clear", precipitation: "none" });
  });
  it("la pluie appelée tombe en neige quand il gèle", () => {
    expect(sousLeCiel({ ...beau, temperatureC: -5 }, "rain").precipitation).toBe("snow");
  });
  it("tombe sur toute la ville, pas sur la ville voisine", () => {
    const parents: Record<string, string> = { auberge: "ville", forge: "ville", moulin: "autre", grotte: "contree", mine: "contree" };
    const ici = (la: string, lieu: string) => cielIci({ lieuId: la }, lieu, (id) => parents[id] ?? null, (id) => id === "ville" || id === "autre");
    expect([ici("auberge", "auberge"), ici("auberge", "forge"), ici("auberge", "ville"), ici("ville", "forge")]).toEqual([true, true, true, true]);
    expect([ici("auberge", "moulin"), ici("auberge", "autre"), ici("grotte", "mine")]).toEqual([false, false, false]);
  });
});
