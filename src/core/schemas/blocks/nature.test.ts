import { describe, expect, it } from "vitest";
import { DEFAULT_PLACE_FINDS_BLOCK_DATA, DEFAULT_SPECIES_BLOCK_DATA, PLACE_FINDS_MAX, noterDesTrouvailles, noterUnLieu, zPlaceFindsBlockData, type PlaceFind } from "./nature";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const trouve = (n: number, day: number): PlaceFind => ({ page: { kind: "entity", id: id(n) }, name: `Espèce ${n}`, family: "fruits", day, date: null });

describe("V4-76 — les trouvailles gardées par les pages", () => {
  it("garde une ligne par espèce, la dernière fois en tête", () => {
    const un = noterDesTrouvailles(DEFAULT_PLACE_FINDS_BLOCK_DATA, [trouve(1, 3), trouve(2, 3)]);
    const deux = noterDesTrouvailles(un, [trouve(2, 5)]);
    expect(deux.entries.map((e) => [e.name, e.day])).toEqual([["Espèce 2", 5], ["Espèce 1", 3]]);
  });

  it("distingue deux espèces inconnues à leurs signes, et tient sous le plafond", () => {
    const inconnue = (name: string): PlaceFind => ({ page: null, name, family: "mushrooms", day: 1, date: null });
    let data = noterDesTrouvailles(DEFAULT_PLACE_FINDS_BLOCK_DATA, [inconnue("Chapeau rouge"), inconnue("Chapeau blanc")]);
    data = noterDesTrouvailles(data, [inconnue("Chapeau rouge")]);
    expect(data.entries).toHaveLength(2);
    for (let i = 0; i < 200; i++) data = noterDesTrouvailles(data, [trouve(i, i)]);
    expect(data.entries).toHaveLength(PLACE_FINDS_MAX);
    expect(zPlaceFindsBlockData.safeParse(data).success).toBe(true);
  });

  it("la page d'une espèce garde un lieu une seule fois", () => {
    const lieu = (n: number, day: number) => ({ place: { kind: "entity" as const, id: id(n) }, name: `Lieu ${n}`, day, date: null });
    const data = [lieu(1, 1), lieu(2, 2), lieu(1, 9)].reduce(noterUnLieu, DEFAULT_SPECIES_BLOCK_DATA);
    expect(data.finds.map((f) => [f.name, f.day])).toEqual([["Lieu 1", 9], ["Lieu 2", 2]]);
  });
});
