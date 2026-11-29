import { describe, expect, it } from "vitest";
import { clueSegment } from "./clues";
import { intrigueSeedOfSegment, questFromClue } from "./contact";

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
