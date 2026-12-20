import { describe, expect, it } from "vitest";
import { resolveEffectList, type EffectNode } from "./triggers";

/** V4-195 (Lueur d'espoir) — l'exécuteur donne le maximum d'un soin à qui porte `heal.received_max` dans ses nombres. */
const soin = [{ action: "heal", who: "self", amount: { op: "add", args: [{ op: "dice", count: 2, faces: 4 }, { op: "num", value: 2 }] } }] as unknown as EffectNode[];
const rng = { nextInt: () => 0 };

describe("heal.received_max dans l'exécuteur", () => {
  it("sous Lueur d'espoir : 2d4 + 2 donnent 10 ; sans, les dés lancés (ici 1 + 1 + 2)", () => {
    const avec = resolveEffectList(soin, { actors: { self: { conditions: [], features: [], numbers: { "heal.received_max": 1 } } } }, { event: "action_taken", subject: "self" }, rng);
    expect(avec[0]).toMatchObject({ action: "heal", amount: 10 });
    const sans = resolveEffectList(soin, { actors: { self: { conditions: [], features: [], numbers: {} } } }, { event: "action_taken", subject: "self" }, rng);
    expect(sans[0]).toMatchObject({ action: "heal", amount: 4 });
  });
});
