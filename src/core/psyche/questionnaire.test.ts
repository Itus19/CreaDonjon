import { describe, expect, it } from "vitest";
import { PERSONALITY_POLE_KEYS, WORLDVIEW_POLE_KEYS } from "./keys";
import { CRAN, DILEMMAS, DILEMMAS_PER_RUN, drawDilemmas, interestsFromAnswers, polesFromAnswers, priorityFromResult } from "./questionnaire";

const TOUS = new Set<string>([...PERSONALITY_POLE_KEYS, ...WORLDVIEW_POLE_KEYS]);

describe("la banque de dilemmes", () => {
  it("compte trente dilemmes, aux identifiants uniques", () => {
    expect(DILEMMAS).toHaveLength(30);
    expect(new Set(DILEMMAS.map((d) => d.id)).size).toBe(30);
  });

  it("chaque réponse déplace exactement deux pôles connus, d'un cran", () => {
    for (const d of DILEMMAS) {
      for (const c of d.choices) {
        const entries = Object.entries(c.deltas);
        expect(entries, d.id).toHaveLength(2);
        for (const [k, v] of entries) {
          expect(TOUS.has(k), `${d.id} : ${k}`).toBe(true);
          expect(Math.abs(v!)).toBe(1);
        }
      }
    }
  });

  it("chaque compromis marque au moins un pôle que les deux valeurs opposées ne touchent pas", () => {
    for (const d of DILEMMAS) {
      const opposes = new Set([...Object.keys(d.choices[0].deltas), ...Object.keys(d.choices[1].deltas)]);
      expect(Object.keys(d.choices[2].deltas).some((k) => !opposes.has(k)), d.id).toBe(true);
    }
  });

  it("chaque pôle est touché par au moins trois dilemmes", () => {
    const compte = new Map<string, number>();
    for (const d of DILEMMAS) for (const k of new Set(d.choices.flatMap((c) => Object.keys(c.deltas)))) compte.set(k, (compte.get(k) ?? 0) + 1);
    for (const k of TOUS) expect(compte.get(k) ?? 0, k).toBeGreaterThanOrEqual(3);
  });
});

describe("tirage d'un passage", () => {
  it("dix dilemmes distincts, toujours les mêmes pour une graine", () => {
    const a = drawDilemmas(7);
    expect(a).toHaveLength(DILEMMAS_PER_RUN);
    expect(new Set(a.map((d) => d.id)).size).toBe(DILEMMAS_PER_RUN);
    expect(drawDilemmas(7).map((d) => d.id)).toEqual(a.map((d) => d.id));
  });

  it("couvre la plupart des quatorze pôles", () => {
    for (let seed = 0; seed < 50; seed++) {
      const touches = new Set(drawDilemmas(seed).flatMap((d) => d.choices.flatMap((c) => Object.keys(c.deltas))));
      expect(touches.size).toBeGreaterThanOrEqual(12);
    }
  });
});

describe("résultat", () => {
  it("une réponse déplace ses deux pôles d'un cran", () => {
    const d = DILEMMAS.find((x) => x.id === "faux-temoignage")!;
    const r = polesFromAnswers([d], { "faux-temoignage": 1 });
    expect(r.worldview.mercy_justice).toBe(CRAN);
    expect(r.personality.frankness_concealment).toBe(CRAN);
    expect(r.personality.curiosity_caution).toBe(0);
  });

  it("un passage complet remplit pôles et convictions, et choisit deux prioritaires", () => {
    const dilemmes = drawDilemmas(3);
    const r = polesFromAnswers(dilemmes, Object.fromEntries(dilemmes.map((d) => [d.id, 0 as const])));
    const marques = [...Object.values(r.personality), ...Object.values(r.worldview)].filter((v) => v !== 0);
    expect(marques.length).toBeGreaterThanOrEqual(8);
    expect(priorityFromResult(r.personality).length).toBeGreaterThan(0);
  });

  it("le compromis déplace ses propres pôles", () => {
    const d = DILEMMAS.find((x) => x.id === "faux-temoignage")!;
    const r = polesFromAnswers([d], { "faux-temoignage": 2 });
    expect(r.personality.frankness_concealment).toBe(-CRAN);
    expect(r.personality.impulse_prudence).toBe(-CRAN);
    expect(r.personality.altruism_selfishness).toBe(0);
  });

  it("une question sans réponse ne compte pas", () => {
    const r = polesFromAnswers(drawDilemmas(1), {});
    expect(Object.values(r.personality).every((v) => v === 0)).toBe(true);
  });
});

describe("centres d'intérêt du questionnaire", () => {
  it("trois passions au plus, deux dégoûts au plus ; un choix des deux côtés reste une passion", () => {
    const out = interestsFromAnswers(["music", "sea", "drink", "magic"], ["sea", "crime", "faith", "art"]);
    expect(out.filter((e) => e.value > 0).map((e) => e.key)).toEqual(["music", "drink", "sea"]);
    expect(out.filter((e) => e.value < 0).map((e) => e.key)).toEqual(["faith", "crime"]);
  });

  it("exclut la sexualité quand on le demande", () => {
    expect(interestsFromAnswers(["sexuality"], [], ["sexuality"])).toEqual([]);
  });
});
