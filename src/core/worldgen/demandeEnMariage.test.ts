import { describe, expect, it } from "vitest";
import { demandeEnMariage, demandeLesUsages, faitDeLaDemande, lienDeLaReponse, REPONSES_A_LA_DEMANDE, repondreALaDemande, type Demande } from "./demandeEnMariage";
import { usagesDeLIntime } from "./intime";

const stricte = usagesDeLIntime({ intimates: [-8, -8, -8, -8], mores: [0, 0, 0, 0, 0, 0] })!;
const libre = usagesDeLIntime({ intimates: [8, 8, 8, 8], mores: [0, 0, 0, 0, 0, 0] })!;
const demande = (d: Partial<Demande> = {}): Demande => ({ adultes: true, usages: libre, pnjUni: false, pjUni: false, penchant: "any", memeGenre: false, amitie: 60, attirance: 60, promis: false, accord: 0, aisance: "enough", ...d });

describe("la demande en mariage (V4-49)", () => {
  it("reconnaît une demande, et rien d'autre", () => {
    for (const t of ["Veux-tu m'épouser ?", "Je te demande en mariage.", "Ilwen, épouse-moi", "Marions-nous", "Je demande sa main à son père", "Célébrons nos noces", "Je veux t’épouser"]) expect(demandeEnMariage(t), t).toBe(true);
    for (const t of ["Qui va-t-il épouser ?", "Je demande une chambre", "Il y a un mariage au temple ?", "Je lui prends la main", "J'épouse la forme du rocher"]) expect(demandeEnMariage(t), t).toBe(false);
  });

  it("reconnaît une question sur les usages", () => {
    for (const t of ["Quelles sont vos coutumes ?", "Parle-moi des usages d'ici", "Comment se marie-t-on ici ?", "Quelles sont les mœurs du coin ?"]) expect(demandeLesUsages(t), t).toBe(true);
    for (const t of ["Quelles sont vos lois ?", "Je me marie demain", "Mon costume est usagé"]) expect(demandeLesUsages(t), t).toBe(false);
  });

  it("rien n'a lieu si l'une des deux personnes n'est pas adulte, quoi qu'elle ressente", () => {
    expect(repondreALaDemande(demande({ adultes: false }))).toBe("not_adult");
    expect(repondreALaDemande(demande({ adultes: false, promis: true }))).toBe("not_adult");
  });

  it("l'orientation et le lien décident d'abord, les usages ensuite", () => {
    expect(repondreALaDemande(demande({ penchant: "none" }))).toBe("not_attracted");
    expect(repondreALaDemande(demande({ penchant: "same" }))).toBe("not_attracted");
    expect(repondreALaDemande(demande({ penchant: "other", memeGenre: true }))).toBe("not_attracted");
    expect(repondreALaDemande(demande({ penchant: "other", memeGenre: null }))).toBe("promised");
    expect(repondreALaDemande(demande({ amitie: 10 }))).toBe("not_in_love");
    expect(repondreALaDemande(demande({ attirance: 0 }))).toBe("not_in_love");
  });

  it("la même demande n'a pas la même suite d'une ville à l'autre", () => {
    const meme = { penchant: "same", memeGenre: true } as const;
    expect(repondreALaDemande(demande(meme))).toBe("promised");
    expect(repondreALaDemande(demande({ ...meme, usages: stricte }))).toBe("refused_by_custom");
    expect(repondreALaDemande(demande({ pnjUni: true, usages: stricte }))).toBe("taken");
    expect(repondreALaDemande(demande({ pnjUni: true }))).toBe("promised");
    expect(repondreALaDemande(demande({ ...meme, usages: { ...libre, acceptance: "tolerated" } }))).toBe("together");
  });

  it("là où l'on arrange les unions, il faut un accord, et la mise du personnage y pèse", () => {
    expect(repondreALaDemande(demande({ usages: stricte, accord: 0.2 }))).toBe("promised");
    expect(repondreALaDemande(demande({ usages: stricte, accord: 0.5, aisance: "destitute" }))).toBe("consent_refused");
    expect(repondreALaDemande(demande({ usages: stricte, accord: 0.5, aisance: "wealthy" }))).toBe("promised");
    expect(repondreALaDemande(demande({ accord: 0.99 }))).toBe("promised");
  });

  it("deux personnes promises se marient, sauf là où l'usage ne célèbre pas leur union", () => {
    expect(repondreALaDemande(demande({ promis: true }))).toBe("wed");
    expect(repondreALaDemande(demande({ promis: true, memeGenre: true, usages: { ...libre, acceptance: "tolerated" } }))).toBe("together");
    expect(lienDeLaReponse("wed")).toBe("married_to");
    expect(lienDeLaReponse("not_in_love")).toBeNull();
  });

  it("chaque réponse a son fait, sans genre supposé", () => {
    for (const r of REPONSES_A_LA_DEMANDE) expect(faitDeLaDemande(r, { pj: "Ada", pnj: "Ilwen", usages: stricte })).not.toMatch(/undefined|, (il|elle) |(il|elle) (dit|refuse|veut)/i);
  });
});
