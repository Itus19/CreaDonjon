import { describe, expect, it, vi } from "vitest";

/**
 * V4-173 — la phrase du rôdeur au tour solo : Voile de la nature, Infatigable,
 * et « ma proie » pour un test de Perception ou de Survie (ex-V4-141).
 */

vi.mock("server-only", () => ({}));

const { gesteDuRodeur, visePaLaMarque } = await import("./rodeurSolo");

describe("gesteDuRodeur", () => {
  it("lit le Voile de la nature et Infatigable, accents et majuscules compris", () => {
    expect(gesteDuRodeur("Je me fonds dans les fourrés")).toBe("veil");
    expect(gesteDuRodeur("j'invoque le Voile de la Nature")).toBe("veil");
    expect(gesteDuRodeur("Je puise dans mes dernières forces")).toBe("tireless");
    expect(gesteDuRodeur("Infatigable !")).toBe("tireless");
  });

  it("ne prend pas une autre phrase", () => {
    expect(gesteDuRodeur("j'attaque le loup")).toBeNull();
    expect(gesteDuRodeur("je suis fatigué")).toBeNull();
  });
});

describe("visePaLaMarque", () => {
  it("reconnaît la proie marquée", () => {
    expect(visePaLaMarque("je piste ma proie")).toBe(true);
    expect(visePaLaMarque("je cherche le loup que j'ai marqué")).toBe(true);
    expect(visePaLaMarque("je cherche des traces")).toBe(false);
  });
});
