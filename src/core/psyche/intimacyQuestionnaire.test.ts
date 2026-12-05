import { describe, expect, it } from "vitest";
import { drawIntimacyQuestions, INTIMACY_QUESTIONS, INTIMACY_QUESTIONS_PER_AXIS, intimacyFromAnswers, withDesire } from "./intimacyQuestionnaire";

describe("la banque de questions d'intimité", () => {
  it("trois questions par axe, aux identifiants uniques, chacune avec trois réponses du − au +", () => {
    expect(new Set(INTIMACY_QUESTIONS.map((q) => q.id)).size).toBe(INTIMACY_QUESTIONS.length);
    for (const axis of ["modesty", "commitment", "desire"] as const) expect(INTIMACY_QUESTIONS.filter((q) => q.axis === axis)).toHaveLength(3);
    for (const q of INTIMACY_QUESTIONS) expect(q.choices.map((c) => c.sign)).toEqual([-1, 0, 1]);
  });
});

describe("tirage", () => {
  it("deux questions par axe, toujours les mêmes pour une graine", () => {
    const a = drawIntimacyQuestions(5, { desire: true });
    expect(a).toHaveLength(3 * INTIMACY_QUESTIONS_PER_AXIS);
    expect(drawIntimacyQuestions(5, { desire: true }).map((q) => q.id)).toEqual(a.map((q) => q.id));
  });

  it("sans désir quand la sexualité n'a pas lieu d'être", () => {
    const a = drawIntimacyQuestions(5, { desire: false });
    expect(a).toHaveLength(2 * INTIMACY_QUESTIONS_PER_AXIS);
    expect(a.some((q) => q.axis === "desire")).toBe(false);
  });
});

describe("résultat", () => {
  const questions = drawIntimacyQuestions(1, { desire: true });
  const reponses = (axis: string, choix: 0 | 1 | 2) => Object.fromEntries(questions.filter((q) => q.axis === axis).map((q) => [q.id, choix]));

  it("deux réponses dans le même sens donnent un penchant net, amorti", () => {
    const r = intimacyFromAnswers(questions, { ...reponses("modesty", 0), ...reponses("commitment", 2) });
    expect(r.modesty).toBeLessThan(-33);
    expect(r.modesty).toBeGreaterThan(-67);
    expect(r.commitment).toBeGreaterThan(33);
    expect(r.desire).toBeNull();
  });

  it("une réponse mesurée ne déplace rien, mais compte comme répondue", () => {
    expect(intimacyFromAnswers(questions, reponses("desire", 1)).desire).toBe(0);
  });

  it("le désir devient l'intérêt « sexualité » ; zéro le retire ; sans réponse, rien ne change", () => {
    const base = [
      { key: "music" as const, value: 70 },
      { key: "sexuality" as const, value: -60 },
    ];
    expect(withDesire(base, null)).toEqual(base);
    expect(withDesire(base, 0)).toEqual([{ key: "music", value: 70 }]);
    expect(withDesire(base, 55)).toEqual([
      { key: "music", value: 70 },
      { key: "sexuality", value: 55 },
    ]);
    expect(withDesire([], -40)).toEqual([{ key: "sexuality", value: -40 }]);
  });
});
