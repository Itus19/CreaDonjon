import { describe, expect, it } from "vitest";
import { drawGameSeed, GAME_SEED_NONE, isGameSeed, seedForGame, settlementForGame } from "./gameSeed";
import { materializeOccupants } from "./occupants";
import type { SettlementBlockData } from "../schemas/blocks/settlement";

const ville: SettlementBlockData = {
  __v: 1,
  seed: 123_456,
  population: 2_000,
  zone: "ville",
  wealth: "correcte",
  biome: "temperate_deciduous_forest",
  peoples: [{ key: "human", share: 100 }],
  trades: [{ key: "farmer", share: 100 }],
};
const auberge = { key: "entite-auberge-1", type: "inn" as const };
const soir = { day: 3, hour: 20 };
const occupants = (graine: number) => materializeOccupants(settlementForGame(ville, graine), auberge, soir);

describe("la graine du monde (V3.2-90)", () => {
  it("une partie sans graine (0) garde exactement ses graines et ses PNJ", () => {
    expect(GAME_SEED_NONE).toBe(0);
    expect(seedForGame(0, 987_654)).toBe(987_654);
    expect(settlementForGame(ville, 0)).toBe(ville);
    expect(occupants(0)).toEqual(materializeOccupants(ville, auberge, soir));
  });

  it("la même graine donne les mêmes occupants pour la même auberge", () => {
    expect(occupants(42)).toEqual(occupants(42));
  });

  it("deux graines différentes donnent deux occupants différents pour la même auberge", () => {
    const a = occupants(42);
    const b = occupants(43);
    expect(a.length).toBeGreaterThan(0);
    expect(b.map((o) => o.seed)).not.toEqual(a.map((o) => o.seed));
  });

  it("change la graine d'une ville sans toucher au reste de l'agrégat", () => {
    const melee = settlementForGame(ville, 7);
    expect(melee.seed).not.toBe(ville.seed);
    expect({ ...melee, seed: ville.seed }).toEqual(ville);
  });

  it("reconnaît une graine de partie : un entier de 1 à 2^32 - 1", () => {
    expect(isGameSeed(1)).toBe(true);
    expect(isGameSeed(0xffffffff)).toBe(true);
    expect(isGameSeed(0)).toBe(false);
    expect(isGameSeed(-1)).toBe(false);
    expect(isGameSeed(1.5)).toBe(false);
    expect(isGameSeed(2 ** 32)).toBe(false);
    expect(isGameSeed("42")).toBe(false);
  });
});

describe("drawGameSeed", () => {
  it("rend une graine de partie valable, et refait le tirage d'un 0", () => {
    const tirages = [0, 0, 77];
    expect(drawGameSeed(() => tirages.shift() ?? 1)).toBe(77);
    for (let i = 0; i < 20; i++) expect(isGameSeed(drawGameSeed())).toBe(true);
  });
});
