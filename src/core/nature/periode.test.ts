import { describe, expect, it } from "vitest";
import { saisonDesNaissances } from "./periode";

describe("la saison des naissances du sauvage (V4-385)", () => {
  const tempere = { meanTempC: 9, seasonalAmplitudeC: 9, humidity: 50, latitude: 48, coastal: false };
  const tropiques = { meanTempC: 26, seasonalAmplitudeC: 2, humidity: 60, latitude: 8, coastal: false };
  it("le printemps, ou le début des pluies ; jamais sans date", () => {
    expect([0, 0.25, 0.5, 0.75].map((f) => saisonDesNaissances(tempere, f))).toEqual([false, true, false, false]);
    expect([0, 0.3, 0.6, 0.9].map((f) => saisonDesNaissances(tropiques, f))).toEqual([false, true, false, false]);
    expect(saisonDesNaissances(tempere, null)).toBe(false);
  });
});
