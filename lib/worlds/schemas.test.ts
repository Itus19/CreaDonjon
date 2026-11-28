import { describe, expect, it } from "vitest";
import { WORLD_EXPORT_FORMAT_VERSION } from "@/src/core/schemas/worldExport";
import { importWorldSchema } from "./schemas";

const data = {
  formatVersion: WORLD_EXPORT_FORMAT_VERSION,
  world: { name: "Essai", calendar: {} },
  ruleset: { kind: "official", baseSystem: "dnd_srd_52" },
  suggestedMode: null,
  entities: [],
  blocks: [],
  relations: [],
  mechanicalRevisions: [],
};

describe("importWorldSchema, la graine d'un import (V3.2-90)", () => {
  it("accepte un import sans graine, ou avec une graine valable", () => {
    expect(importWorldSchema.safeParse({ mode: "solo", data }).success).toBe(true);
    expect(importWorldSchema.safeParse({ mode: "solo", data, worldSeed: 42 }).success).toBe(true);
  });

  it("refuse 0, un nombre négatif, décimal ou trop grand", () => {
    for (const worldSeed of [0, -1, 1.5, 2 ** 32]) {
      expect(importWorldSchema.safeParse({ mode: "solo", data, worldSeed }).success).toBe(false);
    }
  });
});
