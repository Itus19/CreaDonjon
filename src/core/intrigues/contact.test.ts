import { describe, expect, it } from "vitest";
import { clueSegment } from "./clues";
import { intrigueSecrets, intrigueSeedOfSegment, questFromClue } from "./contact";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import type { IntrigueState } from "./progress";

describe("intrigueSeedOfSegment", () => {
  it("retrouve l'intrigue d'un paragraphe d'indice, et seulement d'un indice", () => {
    expect(intrigueSeedOfSegment(clueSegment(4242, { key: "lettre", label: "x", difficulty: "easy" }).id)).toBe(4242);
    expect(intrigueSeedOfSegment("s2")).toBeNull();
    expect(intrigueSeedOfSegment("intrigue-abc-lettre")).toBeNull();
  });
});

describe("questFromClue", () => {
  it("une annonce sérieuse qui ne cite que l'indice découvert et la ville", () => {
    const q = questFromClue("Une lettre cachetée sous une latte.", "Hornver");
    expect(q.title).toBe("Une piste à Hornver : Une lettre cachetée sous une latte");
    expect(q.stakes).toBe("serieux");
    expect(q.objectives.length).toBeGreaterThanOrEqual(2);
  });

  it("un titre trop long est coupé", () => {
    expect(questFromClue("a".repeat(200), "Hornver").title.length).toBeLessThanOrEqual(80);
  });
});

describe("intrigueSecrets", () => {
  const template = INTRIGUE_TEMPLATES.find((t) => t.key === "vengeance_ancienne")!;
  const [r0, r1] = template.roles;
  const state = (over: Partial<IntrigueState> = {}): IntrigueState => ({
    __v: 1,
    templateKey: template.key,
    siteId: "ville",
    roles: { [r0!.key]: "mabelle", [r1!.key]: "garin" },
    seed: 7,
    status: "active",
    stage: 0,
    stageEndsWeek: 3,
    startedWeek: 1,
    endedWeek: null,
    ...over,
  });

  it("un PNJ présent du casting : son rôle et l'étape en cours, pour le MJ seulement", () => {
    const out = intrigueSecrets([state()], [{ id: "mabelle", name: "Mabelle" }]);
    expect(out).toHaveLength(1);
    expect(out[0]!.name).toBe("Mabelle");
    expect(out[0]!.text).toContain(r0!.label);
    expect(out[0]!.text).toContain(template.stages[0]!.label);
  });

  it("une intrigue que le personnage a touchée (une quête en est née) est dite, même sans présent", () => {
    const out = intrigueSecrets([state({ questBlockId: "q1" })], []);
    expect(out).toHaveLength(1);
    expect(out[0]!.name).toBe(template.label);
  });

  it("rien pour une intrigue finie, ni pour un PNJ hors casting", () => {
    expect(intrigueSecrets([state({ status: "thwarted", questBlockId: "q1" })], [{ id: "mabelle", name: "Mabelle" }])).toEqual([]);
    expect(intrigueSecrets([state()], [{ id: "autre", name: "Autre" }])).toEqual([]);
  });

  it("l'habillage remplace le nom du gabarit", () => {
    const dressing = { name: "La rancune de Mabelle", summary: "Mabelle guette Garin.", clues: {} };
    expect(intrigueSecrets([state({ questBlockId: "q1", dressing })], [])[0]!.name).toBe("La rancune de Mabelle");
  });
});
