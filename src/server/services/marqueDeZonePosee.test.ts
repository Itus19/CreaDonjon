import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { zEngineChange } from "@/src/core/rules/engineChange";
import { marqueDeZonePosee } from "./featureActivation";

describe("marqueDeZonePosee (V4-166)", () => {
  it("passe dans un changement signé : une joueuse qui pose une zone à la table n'échoue plus", () => {
    const marque = marqueDeZonePosee(randomUUID(), Date.parse("2026-12-20T15:18:32.310Z"));
    expect(marque.length).toBeLessThanOrEqual(40);
    const change = {
      key_id: "cle",
      nonce: randomUUID(),
      issued_at: new Date().toISOString(),
      campaign_id: randomUUID(),
      changes: [{ kind: "turn_usage", id: randomUUID(), turn_usage: { reaction_at: null, once: { zone_posee: marque } } }],
    };
    expect(zEngineChange.safeParse(change).success).toBe(true);
  });

  it("change d'un geste à l'autre (la base redate le combat)", () => {
    const id = randomUUID();
    expect(marqueDeZonePosee(id, 1_000)).not.toBe(marqueDeZonePosee(id, 2_000));
  });
});
