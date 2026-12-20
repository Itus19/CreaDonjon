import { describe, expect, it } from "vitest";
import type { Rng } from "../dice/rng";
import { zZoneBrick } from "../schemas/rule-blocks/effectVocabulary";
import { figerZone, resoudreCoup } from "./zones";

/**
 * V4-195 — Tempête de neige : « JS de Dextérité, sous peine de subir l'état À
 * terre et de perdre sa Concentration ». Le coup de zone porte
 * `breaks_concentration` ; raté, l'issue le dit (`rompConcentration`), et
 * l'appelant rompt la concentration de la créature frappée.
 */
const sansDe: Rng = { nextInt: () => 0 };
const zone = zZoneBrick.parse({
  area: { shape: "cylinder", size: 6, height: 12, origin: "point" },
  anchor: "spell_object",
  affects: "all",
  hits: [{ when: ["enter", "turn_start"], save: { ability: "dex", dc: { op: "ref", name: "spell_save_dc" } }, conditions: ["prone"], breaks_concentration: true }],
});

describe("breaks_concentration", () => {
  const coup = figerZone(zone, { spell_save_dc: 15 }).hits![0]!;
  it("figé avec le coup", () => {
    expect(coup.breaks_concentration).toBe(true);
  });
  it("raté : À terre, et la concentration rompue", () => {
    expect(resoudreCoup(coup, 10, sansDe)).toEqual({ sauvegarde: 10, reussie: false, degats: null, conditions: ["prone"], rompConcentration: true });
  });
  it("réussi : rien", () => {
    expect(resoudreCoup(coup, 15, sansDe)).toEqual({ sauvegarde: 15, reussie: true, degats: null, conditions: [] });
  });
});
