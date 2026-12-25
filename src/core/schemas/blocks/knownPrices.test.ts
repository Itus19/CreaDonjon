import { describe, expect, it } from "vitest";
import { DEFAULT_KNOWN_PRICES_BLOCK_DATA, retenirDesCours, zKnownPricesBlockData, type CoursConnu } from "./knownPrices";

const cours = (p: Partial<CoursConnu>): CoursConnu => ({ good: "sel", level: "rare", price_cp: null, day: 10, date: null, source: "rumour", ...p });

describe("retenirDesCours", () => {
  it("la nouvelle la plus récente l'emporte, l'ancienne ne revient pas", () => {
    const un = retenirDesCours(DEFAULT_KNOWN_PRICES_BLOCK_DATA, [cours({})])!;
    expect(zKnownPricesBlockData.parse(un).entries).toHaveLength(1);
    const deux = retenirDesCours(un, [cours({ day: 14, level: "abondant" })])!;
    expect(deux.entries).toEqual([cours({ day: 14, level: "abondant" })]);
    expect(retenirDesCours(deux, [cours({})])).toBeNull();
  });

  it("le même jour, ce qu'on a vu l'emporte sur ce qu'on a entendu", () => {
    const entendu = retenirDesCours(DEFAULT_KNOWN_PRICES_BLOCK_DATA, [cours({})])!;
    const vu = retenirDesCours(entendu, [cours({ source: "seen", price_cp: 375 })])!;
    expect(vu.entries[0].price_cp).toBe(375);
    expect(retenirDesCours(vu, [cours({})])).toBeNull();
  });
});
