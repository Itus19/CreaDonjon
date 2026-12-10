import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { zGrantedSpellsBlockData } from "../schemas/rule-blocks/blocks";

/**
 * V4-57 / V4-58 — `data/srd/granted-spells-2024.json` est de la DONNÉE saisie
 * à la main : chaque entrée doit passer le schéma du bloc `granted_spells`,
 * sans quoi l'import la refuse.
 */
const RAW = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/granted-spells-2024.json"), "utf-8")) as Record<string, { _regle?: string; spells?: unknown }>;
const entrees = Object.entries(RAW).filter(([k]) => !k.startsWith("_"));

describe("les sorts accordés du SRD écrits à la main", () => {
  it("chaque entrée passe le schéma du bloc et dit sa règle", () => {
    for (const [key, value] of entrees) {
      expect(zGrantedSpellsBlockData.safeParse({ spells: value.spells }).success, key).toBe(true);
      expect(value._regle, key).toBeTruthy();
    }
  });

  it("V4-58 : le Drow apprend Lumières dansantes, puis Lueurs féeriques au niveau 3 et Ténèbres au niveau 5, une fois par repos long", () => {
    const spells = zGrantedSpellsBlockData.parse({ spells: RAW["elven-lineage-drow"].spells }).spells;
    expect(spells.map((s) => [s.key, s.at_level ?? 1, s.free_cast?.uses ?? null])).toEqual([
      ["dancing-lights", 1, null],
      ["faerie-fire", 3, 1],
      ["darkness", 5, 1],
    ]);
  });
});
