import { describe, expect, it } from "vitest";
import { cibleDuPulse, type ElementPulsable } from "./pulse";

/** Un faux élément : `bouton` est l'ancêtre trouvé par `closest`, `desactive` dit s'il répond à `:disabled`. */
function faux(bouton: { desactive: boolean } | null): ElementPulsable {
  const ancetre: ElementPulsable | null = bouton
    ? { closest: () => ancetre, matches: (s) => bouton.desactive && s.includes(":disabled") }
    : null;
  return { closest: () => ancetre, matches: () => false };
}

describe("cibleDuPulse", () => {
  it("anime le bouton qui contient la cible du clic", () => {
    const cible = faux({ desactive: false });
    expect(cibleDuPulse(cible)).toBe(cible.closest("button"));
  });

  it("n'anime pas un bouton désactivé", () => {
    expect(cibleDuPulse(faux({ desactive: true }))).toBeNull();
  });

  it("n'anime rien hors d'un bouton", () => {
    expect(cibleDuPulse(faux(null))).toBeNull();
    expect(cibleDuPulse(null)).toBeNull();
  });
});
