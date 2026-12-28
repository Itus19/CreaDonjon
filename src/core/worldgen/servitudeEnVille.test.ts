import { describe, expect, it } from "vitest";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import type { ServitudePresente } from "./servitude";
import { direLeStatut, phraseDeLaServitude, servitudeEnMots, STATUTS, statutDeLaPersonne } from "./servitudeEnVille";
import { facteurDeViolence, TOUT_SOBRE, violenceDeLaVille } from "./violenceEnVille";

const LOI_ADMISE = [2, 2, 0, 1, 1, 0, 2, 0];
const LOI_INTERDITE = [0, 0, 0, 1, 0, 0, 0, 0];
const ville = (bondage?: ServitudePresente): SettlementBlockData =>
  zSettlementBlockData.parse({
    __v: 1,
    seed: 7,
    population: 3_000,
    zone: "ville",
    wealth: "correcte",
    biome: "grassland",
    history_present: { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, ...(bondage ? { bondage } : {}) },
  });
const admise: ServitudePresente = { law: LOI_ADMISE, share: 20, origin: "Karn", market: "open" };
const cachee: ServitudePresente = { law: LOI_INTERDITE, share: 2, origin: null, market: "hidden" };
const CRU = { violence_crue: true, themes_durs: true };

const compter = (v: SettlementBlockData, chef: boolean, age = 30) => {
  const n: Record<string, number> = {};
  for (let seed = 1; seed <= 2_000; seed++) {
    const s = statutDeLaPersonne({ seed, age, adulte: 18, chef }, v);
    if (s) n[s] = (n[s] ?? 0) + 1;
  }
  return n;
};

describe("la servitude vue de près (V4-219)", () => {
  it("les gens tenus suivent la part de la ville ; une histoire plus ancienne ne change personne", () => {
    const n = compter(ville(admise), false);
    expect(n.enslaved! / 2_000).toBeGreaterThan(0.17);
    expect(n.enslaved! / 2_000).toBeLessThan(0.23);
    expect(n.freed).toBeGreaterThan(0);
    expect(n.serf).toBeGreaterThan(0);
    expect(compter(ville(), false)).toEqual({});
  });

  it("jamais un enfant, et qui tient un lieu n'est tenu par personne", () => {
    expect(compter(ville(admise), false, 12)).toEqual({});
    const n = compter(ville(admise), true);
    expect(n.enslaved).toBeUndefined();
    expect(n.serf).toBeUndefined();
    expect(n.master).toBeGreaterThan(0);
  });

  it("le statut d'une personne est le même à chaque visite", () => {
    const p = { seed: 41, age: 30, adulte: 18, chef: false };
    expect(statutDeLaPersonne(p, ville(admise))).toBe(statutDeLaPersonne(p, ville(admise)));
  });

  it("dit la loi, l'origine et le marché ; là où c'est interdit, la traite se cache", () => {
    expect(phraseDeLaServitude(admise, TOUT_SOBRE)).toContain("viennent de Karn");
    expect(phraseDeLaServitude(admise, TOUT_SOBRE)).toContain("au grand jour");
    expect(phraseDeLaServitude(cachee, TOUT_SOBRE)).toContain("en cachette");
    expect(phraseDeLaServitude(cachee, CRU)).not.toContain("au grand jour");
    expect(servitudeEnMots(cachee)).toBe("Interdite · traite cachée · quelques personnes tenues");
    expect(direLeStatut("trader", cachee, TOUT_SOBRE)).toContain("cachette");
  });

  it("reste sobre sans les réglages, et ne met jamais en scène de violence sexuelle", () => {
    expect(phraseDeLaServitude(admise, TOUT_SOBRE)).not.toMatch(/enchaîn|dents/);
    for (const statut of STATUTS) {
      expect(direLeStatut(statut, admise, TOUT_SOBRE)).not.toMatch(/fers|fer reste|chaînes/);
      expect(direLeStatut(statut, admise, CRU)).not.toMatch(/viol|enfant/);
    }
  });

  it("la violence de la ville la lit : admise ou tue selon la loi, et le travail forcé passe dans les rues", () => {
    const forme = (b: ServitudePresente) => violenceDeLaVille(ville(b)).formes.servitude;
    expect(forme(admise)).toMatchObject({ statut: "admitted", causes: ["des gens tenus par d'autres", "un marché où l'on vend des gens"] });
    expect(forme(cachee).statut).toBe("punished");
    expect(forme(admise).niveau).toBeGreaterThan(forme(cachee).niveau);
    expect(facteurDeViolence("travail_force", ville(admise).history_present)).toBe(1);
    expect(facteurDeViolence("travail_force", ville({ ...cachee, share: 0 }).history_present)).toBe(0);
  });
});
