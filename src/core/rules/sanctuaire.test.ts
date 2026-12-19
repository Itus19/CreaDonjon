import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { runEffectList } from "./effectList";
import { effectFromRow, effectToRow } from "./durableEffects";
import type { EffectPayload } from "../schemas/rule-blocks/effectVocabulary";

/** V4-195 — Sanctuaire : la garde (`ward`), son DD figé à la pose avec les nombres du lanceur. */
describe("Sanctuaire : le JS de qui vise le porteur (V4-195)", () => {
  const donnees = JSON.parse(readFileSync("data/srd/spell-effects-2024.json", "utf8")) as Record<string, { payload: EffectPayload }>;
  const sort = donnees["sanctuary"]!.payload;

  it("le DD du sort se fige sur l'effet posé, et sa ligne le garde", () => {
    const joue = runEffectList({
      effects: sort.effects,
      durableEffects: sort.durable_effects,
      actorId: "clerc",
      targetIds: ["ysolde"],
      ctx: { actors: { clerc: { conditions: [], features: [], numbers: { spell_save_dc: 14 } }, ysolde: { conditions: [], features: [], numbers: {} } } },
      originId: "spell:sanctuary",
      currentTurn: null,
      round: null,
      rng: { nextInt: () => 0 },
    });
    expect(joue.ok).toBe(true);
    const pose = joue.ok ? joue.applied[0]! : null;
    expect(pose?.garde).toEqual({ ability: "wis", dc: 14 });
    const l = effectToRow(pose!, "sanctuary");
    expect(effectFromRow({ id: "e1", label: l.label, source_key: "sanctuary", modifiers: l.modifiers, duration: l.duration, payload: l.payload }, "ysolde")?.garde).toEqual({ ability: "wis", dc: 14 });
  });
});
