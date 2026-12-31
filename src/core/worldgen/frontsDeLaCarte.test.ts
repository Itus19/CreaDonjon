import { describe, expect, it } from "vitest";
import { ventsMeles } from "./frontsDeLaCarte";

const VENTS = [{ latitude: 45, direction: 45 }, { latitude: 15, direction: 225 }];
const part = (lat: number, to: number) => ventsMeles(VENTS, lat).find((v) => v.to === to)?.share ?? 0;

describe("ventsMeles (V5-15)", () => {
  it("une carte sans vents ne pose rien", () => {
    expect(ventsMeles(undefined, 40)).toEqual([]);
  });
  it("loin d'une limite, un seul vent ; à la limite, moitié-moitié, sans saut", () => {
    expect(ventsMeles(VENTS, 45)).toEqual([{ to: 45, share: 1 }]);
    expect(part(30, 45)).toBeCloseTo(0.5);
    for (let lat = 20; lat < 40; lat += 0.25) expect(Math.abs(part(lat + 0.25, 45) - part(lat, 45))).toBeLessThan(0.08);
  });
});
