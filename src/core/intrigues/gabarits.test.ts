import { describe, expect, it } from "vitest";
import { MOTIVES } from "../psyche/motives";
import { castIntrigue, chooseIntrigue } from "./casting";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import { VIVIER_ESSAI } from "./vivierEssai";

const OPTS = { playerMayTakeRoles: false };

describe("la banque des gabarits de départ (V3.2-110)", () => {
  it("compte une vingtaine de gabarits aux clés uniques", () => {
    expect(INTRIGUE_TEMPLATES.length).toBeGreaterThanOrEqual(20);
    const keys = INTRIGUE_TEMPLATES.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("couvre chaque motif par au moins un instigateur", () => {
    const couverts = new Set(
      INTRIGUE_TEMPLATES.flatMap((t) => t.roles[0]!.conditions.flatMap((c) => (c.kind === "motive" ? c.in : []))),
    );
    for (const m of MOTIVES) expect(couverts, `motif sans gabarit : ${m}`).toContain(m);
  });

  it("chaque gabarit pose au moins un indice : le personnage peut toujours tomber dessus", () => {
    for (const t of INTRIGUE_TEMPLATES) {
      expect(t.stages.some((s) => s.clues.length > 0), t.key).toBe(true);
    }
  });

  it("au moins dix gabarits trouvent une distribution dans le vivier de test", () => {
    const distribues = INTRIGUE_TEMPLATES.filter((t) => castIntrigue(t, VIVIER_ESSAI, 1, OPTS) !== null).map((t) => t.key);
    expect(distribues.length, distribues.join(", ")).toBeGreaterThanOrEqual(10);
  });

  it("une ville calme, sans pègre ni crise, n'ouvre pas les gabarits qui les exigent", () => {
    const calme = { ...VIVIER_ESSAI, regime: {} };
    for (const key of ["complot_contre_le_pouvoir", "contrebande", "extorsion_du_quartier"]) {
      const t = INTRIGUE_TEMPLATES.find((g) => g.key === key)!;
      expect(castIntrigue(t, calme, 1, OPTS), key).toBeNull();
    }
  });

  it("le tirage d'une intrigue est reproductible et varie avec la graine", () => {
    const vus = new Set<string>();
    for (let seed = 0; seed < 30; seed++) {
      const a = chooseIntrigue(INTRIGUE_TEMPLATES, VIVIER_ESSAI, seed, OPTS);
      expect(a).toEqual(chooseIntrigue(INTRIGUE_TEMPLATES, VIVIER_ESSAI, seed, OPTS));
      vus.add(a!.templateKey);
    }
    expect(vus.size).toBeGreaterThan(3);
  });
});
