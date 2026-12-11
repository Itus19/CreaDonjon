import { describe, expect, it } from "vitest";
import type { Rng } from "../dice/rng";
import { bonusDePerception, chercherLeCache, peutSeCacherEnCombat, DD_SE_CACHER } from "./cache";

const de = (valeur: number): Rng => ({ nextInt: () => valeur - 1 });

describe("V4-125 — se cacher et chercher en solo", () => {
  it("se cacher : DD 15, jamais au contact d'un ennemi debout", () => {
    expect(DD_SE_CACHER).toBe(15);
    expect(peutSeCacherEnCombat({ total: 15, ennemisAuContact: 0 })).toEqual({ cache: true });
    expect(peutSeCacherEnCombat({ total: 14, ennemisAuContact: 0 })).toEqual({ cache: false, raison: "rate" });
    expect(peutSeCacherEnCombat({ total: 20, ennemisAuContact: 1 })).toEqual({ cache: false, raison: "au_contact" });
  });
  it("la Perception passive suffit, sinon l'action Chercher", () => {
    expect(chercherLeCache({ bonusPerception: 5, stealthTotal: 15 }, de(1))).toEqual({ trouve: true, parPassive: true });
    const r = chercherLeCache({ bonusPerception: 2, stealthTotal: 18 }, de(17));
    expect(r).toMatchObject({ trouve: true, parPassive: false, jet: { naturel: 17, total: 19 } });
    expect(chercherLeCache({ bonusPerception: 2, stealthTotal: 18 }, de(3))).toMatchObject({ trouve: false, parPassive: false });
  });
  it("le bonus de Perception d'une fiche allégée : la compétence, sinon la Sagesse", () => {
    expect(bonusDePerception({ skills: { Perception: 4 }, abilities: { wis: 10 } })).toBe(4);
    expect(bonusDePerception({ skills: { perception: 3 }, abilities: { wis: 10 } })).toBe(3);
    expect(bonusDePerception({ abilities: { wis: 14 } })).toBe(2);
  });
});

describe("V4-110 — Discrétion naturelle (hide.behind_larger)", () => {
  const halfelin = { capacites: { "hide.behind_larger": 1 }, taille: "small" as const };
  it("un halfelin au contact d'un ennemi se cache derrière une alliée Moyenne ; sans la capacité, refusé", () => {
    expect(peutSeCacherEnCombat({ total: 16, ennemisAuContact: 1, ...halfelin, voisins: ["medium"] })).toEqual({ cache: true, derriere: true });
    expect(peutSeCacherEnCombat({ total: 16, ennemisAuContact: 1, taille: "small", voisins: ["medium"] })).toEqual({ cache: false, raison: "au_contact" });
  });
  it("une voisine de sa taille ne le voile pas ; le DD 15 reste dû", () => {
    expect(peutSeCacherEnCombat({ total: 16, ennemisAuContact: 1, ...halfelin, voisins: ["small", "tiny"] })).toEqual({ cache: false, raison: "au_contact" });
    expect(peutSeCacherEnCombat({ total: 12, ennemisAuContact: 1, ...halfelin, voisins: ["large"] })).toEqual({ cache: false, raison: "rate" });
  });
  it("sans ennemi au contact, rien ne change", () => {
    expect(peutSeCacherEnCombat({ total: 15, ennemisAuContact: 0, ...halfelin })).toEqual({ cache: true });
  });
});
