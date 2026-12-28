import { describe, expect, it } from "vitest";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { commerceCherche, estCache, infoboxDuLieuDuVice, LIEU_DU_COMMERCE, lieuxDuVice, reponseSurLeVice, saitOuCEst } from "./lieuxDuVice";
import { attachedPeople, materializeOccupants, type OccupantPlaceType } from "./occupants";
import { occupantTrait, placeTypeOf } from "./placePresence";
import { estDeCesArchetypes } from "./archetypes";
import { INTERDIT, LIBRE } from "./vice";

const ville = (users: number, weight: number, laws: number[], extra: Partial<SettlementBlockData> = {}): SettlementBlockData => ({
  __v: 1, seed: 11, population: 12_000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest", peoples: [], trades: [],
  history_present: { stability: 0.8, famine: null, epidemic: null, refugees: 0, war: null, vice: { users, weight, laws } },
  ...extra,
});
const sansHistoire: SettlementBlockData = { ...ville(0, 0, [0, 0, 0, 0]), history_present: undefined };
const gens = (s: SettlementBlockData, type: OccupantPlaceType, lieux = 60) => Array.from({ length: lieux }, (_, i) => attachedPeople(s, { key: `lieu-${i}`, type }, 10)).flat();

describe("V4-217 — les lieux du vice d'une ville", () => {
  it("se retirent de la graine, suivent la part de la ville et portent sa loi", () => {
    const calme = Array.from({ length: 40 }, (_, seed) => lieuxDuVice(ville(0.03, 0.03, [0, 0, 0, 0], { seed, population: 3_000 })).length);
    const vicieuse = Array.from({ length: 40 }, (_, seed) => lieuxDuVice(ville(0.2, 0.3, [0, 0, 0, 0], { seed, population: 3_000 })).length);
    const somme = (l: number[]) => l.reduce((a, b) => a + b, 0);
    expect(somme(vicieuse)).toBeGreaterThan(somme(calme) * 2);
    const v = ville(0.1, 0.1, [INTERDIT, 1, 2, 3]);
    expect(lieuxDuVice(v)).toEqual(lieuxDuVice(v));
    expect(new Set(lieuxDuVice(v).map((l) => l.name)).size).toBe(lieuxDuVice(v).length);
    for (const l of lieuxDuVice(v)) expect(l.statut).toBe([INTERDIT, 1, 2, 3][l.commerce]);
    expect(lieuxDuVice(sansHistoire)).toEqual([]);
  });

  it("la page d'un lieu dit son type, que le moteur relit", () => {
    for (const [commerce, type] of LIEU_DU_COMMERCE.entries()) {
      expect(placeTypeOf("Le Demi-jour", infoboxDuLieuDuVice({ commerce, type, name: "Le Demi-jour", statut: LIBRE }, "Hornver").entries)).toBe(type);
    }
  });

  it("un interdit cache le lieu ; sans histoire, rien n'est caché", () => {
    const v = ville(0.1, 0.1, [INTERDIT, 0, 0, 0]);
    expect(estCache(v, "smoking_den")).toBe(true);
    expect(estCache(v, "gambling_house")).toBe(false);
    expect(estCache(v, "tavern")).toBe(false);
    expect(estCache(sansHistoire, "smoking_den")).toBe(false);
  });

  it("la phrase dit ce qu'elle cherche, et rien quand elle marchande ou parle d'autre chose", () => {
    expect(commerceCherche("Où trouver de l'opium par ici ?")).toBe(0);
    expect(commerceCherche("Je cherche un tripot")).toBe(1);
    expect(commerceCherche("Y a-t-il une maison close dans le quartier ?")).toBe(2);
    expect(commerceCherche("Tu connais une fosse de combat ?")).toBe(3);
    expect(commerceCherche("Je lui vends mon opium")).toBeNull();
    expect(commerceCherche("Je cherche une auberge")).toBeNull();
    expect(commerceCherche("Le tripot est bruyant")).toBeNull();
  });

  it("un lieu interdit ne s'indique que par quelqu'un du milieu", () => {
    expect(saitOuCEst(0, { archetype: "revendeur" })).toBe(true);
    expect(saitOuCEst(0, { archetype: "artisan", consomme: true })).toBe(true);
    expect(saitOuCEst(0, { archetype: "joueur" })).toBe(false);
    expect(saitOuCEst(1, { archetype: "joueur" })).toBe(true);
    expect(saitOuCEst(1, { archetype: "garde" })).toBe(false);
    const p = { commerce: 0, lieu: { name: "Le Demi-jour", statut: INTERDIT }, interdit: true };
    expect(reponseSurLeVice({ ...p, dit: false })).not.toContain("Demi-jour");
    expect(reponseSurLeVice({ ...p, dit: true })).toContain("Demi-jour");
  });
});

describe("V4-217 — les gens du vice", () => {
  it("revendent et consomment à hauteur de la part de la ville, jamais les plus jeunes", () => {
    const part = (s: SettlementBlockData) => gens(s, "tavern").filter((o) => o.consomme).length / gens(s, "tavern").length;
    expect(part(sansHistoire)).toBe(0);
    expect(part(ville(0.05, 0.06, [0, 0, 0, 0]))).toBeGreaterThan(0);
    expect(part(ville(0.3, 0.06, [0, 0, 0, 0]))).toBeGreaterThan(part(ville(0.05, 0.06, [0, 0, 0, 0])) * 2);
    const revendeurs = gens(ville(0.2, 0.06, [0, 0, 0, 0]), "tavern").filter((o) => o.archetype === "revendeur");
    expect(revendeurs.length).toBeGreaterThan(0);
    expect([...revendeurs, ...gens(ville(0.3, 0.06, [0, 0, 0, 0]), "tavern").filter((o) => o.consomme)].every((o) => o.ageBand !== "young")).toBe(true);
    expect(gens(sansHistoire, "market").some((o) => o.archetype === "revendeur")).toBe(false);
  });

  it("ne change aucun autre tirage : mêmes graines, mêmes métiers, mêmes âges", () => {
    const nu = (s: SettlementBlockData) => gens(s, "tavern").map((o) => [o.seed, o.trade, o.ageBand, o.people]);
    expect(nu(ville(0.3, 0.3, [0, 0, 0, 0]))).toEqual(nu(sansHistoire));
  });

  it("dans un lieu du vice, il n'y a que des adultes, à toute heure", () => {
    const v = ville(0.2, 0.2, [0, 0, 0, 0], { wealth: "reputee", zone: "capitale" });
    for (const type of LIEU_DU_COMMERCE) {
      let vus = 0;
      for (let lieu = 0; lieu < 8; lieu++) {
        for (let hour = 0; hour < 24; hour++) {
          const la = materializeOccupants(v, { key: `l-${lieu}`, type }, { day: 4 + lieu, hour });
          vus += la.length;
          expect(la.every((o) => o.ageBand !== "young" && o.archetype !== "enfant")).toBe(true);
        }
      }
      expect(vus).toBeGreaterThan(0);
    }
  });

  it("on voit qui consomme, et qui revend vaut un malfrat pour une intrigue", () => {
    expect(occupantTrait({ archetype: "journalier", seed: 4, consomme: true })).toBe("Journalier, le regard vitreux");
    expect(occupantTrait({ archetype: "journalier", seed: 4 })).toBe("Journalier");
    expect(estDeCesArchetypes("revendeur", ["malfrat"])).toBe(true);
    expect(estDeCesArchetypes("revendeur", ["garde"])).toBe(false);
    expect(estDeCesArchetypes(null, ["malfrat"])).toBe(false);
  });
});
