import { describe, expect, it } from "vitest";
import { retourDesUsages, usagesAvantLeRepos } from "./reposDuPnj";
import { archetypeParCle } from "../worldgen/archetypes";

const h = (jour: number, heure: number) => jour * 24 * 60 + heure * 60;

describe("V4-198 — le repos long d'un PNJ lui rend ses sorts bornés", () => {
  it("sans routine, il dort la nuit : ses sorts reviennent à la première aube d'au moins 8 heures après son dernier sort", () => {
    expect(retourDesUsages(h(3, 20), null)).toBe(h(4, 6));
    expect(retourDesUsages(h(3, 22), null)).toBe(h(4, 6));
    // Lancé à 3 h : 6 h le jour même vient trop tôt.
    expect(retourDesUsages(h(3, 3), null)).toBe(h(4, 6));
  });

  it("un garde se repose quand sa routine le laisse chez lui huit heures d'affilée, la nuit ou au sortir de sa nuit de garde", () => {
    const garde = archetypeParCle("garde")!;
    expect(garde).toBeTruthy();
    // Sur ses graines, au moins un garde se lève à une autre heure que l'aube : celui qui sort de sa nuit de garde.
    const heures = new Set<number>();
    for (let seed = 1; seed <= 30; seed++) {
      const retour = retourDesUsages(h(3, 20), { seed, archetype: garde });
      expect(retour).toBeGreaterThanOrEqual(h(3, 20) + 8 * 60);
      expect(retour).toBeLessThanOrEqual(h(6, 20));
      heures.add(Math.floor(retour / 60) % 24);
    }
    expect([...heures].some((x) => x >= 10)).toBe(true);
  });

  it("un joueur qui rentre de la taverne au petit matin dort de jour", () => {
    const joueur = archetypeParCle("joueur")!;
    for (let seed = 1; seed <= 10; seed++) {
      const retour = retourDesUsages(h(3, 21), { seed, archetype: joueur });
      expect(retour).toBeGreaterThanOrEqual(h(3, 21) + 8 * 60);
    }
  });

  it("garde les usages des sorts bornés jusqu'à leur retour, puis les rend", () => {
    expect(usagesAvantLeRepos({ retour: h(4, 6), cles: { "spell:silent-image": 1 } }, h(4, 2))).toEqual({ "spell:silent-image": 1 });
    expect(usagesAvantLeRepos({ retour: h(4, 6), cles: { "spell:silent-image": 1 } }, h(4, 6))).toEqual({});
    expect(usagesAvantLeRepos(undefined, h(3, 3))).toEqual({});
  });
});
