import { describe, expect, it } from "vitest";
import { zEventTrigger } from "../schemas/rule-blocks/playable";

/** V4-197 (Revitalisation) — la chute à 0 PV d'un allié à portée, un déclencheur que l'on rattrape. */
describe("le déclencheur `drops_to_zero` d'un allié", () => {
  const t = (subject: string, range?: number) => zEventTrigger.safeParse({ on: "event", event: "drops_to_zero", subject, ...(range ? { range: { value: range, unit: "m" } } : {}) }).success;
  it("un allié, avec ou sans portée : permis ; soi-même : sans portée seulement ; un ennemi : refusé", () => {
    expect(t("ally", 9)).toBe(true);
    expect(t("ally")).toBe(true);
    expect(t("self")).toBe(true);
    expect(t("self", 9)).toBe(false);
    expect(t("enemy")).toBe(false);
  });
});
