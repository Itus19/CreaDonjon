import { describe, expect, it } from "vitest";
import { DESIRE_QUESTIONS_PER_RUN, desireScaleDelta, drawIntimacyQuestions, INTIMACY_QUESTIONS, INTIMACY_QUESTIONS_PER_AXIS, INTIME_CRAN, intimacyFromAnswers, withDesire } from "./intimacyQuestionnaire";

describe("la banque de questions d'intimité", () => {
  it("trois dilemmes pour la pudeur, l'engagement et la nudité vue, deux pour la nudité personnelle et le désir, chacun avec trois réponses du − au +", () => {
    expect(new Set(INTIMACY_QUESTIONS.map((q) => q.id)).size).toBe(INTIMACY_QUESTIONS.length);
    for (const axis of ["modesty", "commitment", "nudity_seen"] as const) expect(INTIMACY_QUESTIONS.filter((q) => q.axis === axis)).toHaveLength(3);
    expect(INTIMACY_QUESTIONS.filter((q) => q.axis === "nudity_self")).toHaveLength(2);
    expect(INTIMACY_QUESTIONS.filter((q) => q.axis === "desire")).toHaveLength(2);
    for (const q of INTIMACY_QUESTIONS) expect(q.choices.map((c) => c.sign)).toEqual([-1, 0, 1]);
  });
});

describe("tirage", () => {
  it("deux dilemmes par axe, un pour le désir, toujours les mêmes pour une graine", () => {
    const a = drawIntimacyQuestions(5, { desire: true });
    expect(a).toHaveLength(4 * INTIMACY_QUESTIONS_PER_AXIS + DESIRE_QUESTIONS_PER_RUN);
    expect(drawIntimacyQuestions(5, { desire: true }).map((q) => q.id)).toEqual(a.map((q) => q.id));
  });

  it("la nudité personnelle pose toujours sa paire, parmi des personnes nues d'abord", () => {
    for (const seed of [1, 2, 3]) expect(drawIntimacyQuestions(seed, { desire: false }).filter((q) => q.axis === "nudity_self").map((q) => q.id)).toEqual(["bains-tous-nus", "seul-nu-aux-bains"]);
  });

  it("sans désir quand la sexualité n'a pas lieu d'être", () => {
    const a = drawIntimacyQuestions(5, { desire: false });
    expect(a).toHaveLength(4 * INTIMACY_QUESTIONS_PER_AXIS);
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

  it("l'échelle de 1 à 10 va d'un cran vers l'aversion à un cran vers le désir, et compte en dernier", () => {
    expect(desireScaleDelta(1)).toBe(-INTIME_CRAN);
    expect(desireScaleDelta(10)).toBe(INTIME_CRAN);
    expect(Math.abs(desireScaleDelta(5))).toBeLessThan(5);
    expect(desireScaleDelta(42)).toBe(INTIME_CRAN);
    expect(intimacyFromAnswers(questions, {}, 10).desire).toBe(INTIME_CRAN);
    expect(intimacyFromAnswers(questions, {}, null).desire).toBeNull();
    const fort = intimacyFromAnswers(questions, reponses("desire", 2), 10).desire!;
    expect(fort).toBeGreaterThan(INTIME_CRAN);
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
