import { describe, expect, it } from "vitest";
import { retourDesUsages, usagesAvantLeRepos, vieDansLaScene } from "./reposDuPnj";
import { emptyScene } from "./scene";
import { poserLaVie } from "./sceneLife";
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

  it("un rendez-vous de nuit de son agenda interrompt son repos ; il repart de zéro ensuite", () => {
    const agenda = [{ from: { day: 4, hour: 1 }, to: { day: 4, hour: 3 }, where: "quai", reason: "rendez-vous" }];
    // Sorti de 1 h à 3 h : il ne lui reste que trois heures avant 6 h, il refait sa nuit suivante.
    expect(retourDesUsages(h(3, 20), { seed: 1, archetype: null, agenda })).toBe(h(5, 6));
    const artisane = archetypeParCle("artisan")!;
    const sans = retourDesUsages(h(3, 20), { seed: 4, archetype: artisane });
    const avec = retourDesUsages(h(3, 20), { seed: 4, archetype: artisane, agenda });
    expect(avec).toBeGreaterThan(sans);
  });

  it("en prison ou blessé, il se repose quand même ; parti ailleurs, il dort la nuit", () => {
    const garde = archetypeParCle("garde")!;
    // En prison d'affilée : huit heures pleines tout de suite.
    expect(retourDesUsages(h(3, 10), { seed: 2, archetype: garde, conditions: [{ kind: "prison", from: { day: 3, hour: 0 } }] })).toBe(h(3, 18));
    expect(retourDesUsages(h(3, 10), { seed: 2, archetype: garde, conditions: [{ kind: "injured", from: { day: 3, hour: 0 } }] })).toBe(h(3, 18));
    // En fuite : il dort de 22 h à 6 h, où qu'il soit.
    expect(retourDesUsages(h(3, 10), { seed: 2, archetype: garde, conditions: [{ kind: "fled", from: { day: 3, hour: 0 } }] })).toBe(h(4, 6));
  });

  it("garde les usages des sorts bornés jusqu'à leur retour, puis les rend", () => {
    expect(usagesAvantLeRepos({ retour: h(4, 6), cles: { "spell:silent-image": 1 } }, h(4, 2))).toEqual({ "spell:silent-image": 1 });
    expect(usagesAvantLeRepos({ retour: h(4, 6), cles: { "spell:silent-image": 1 } }, h(4, 6))).toEqual({});
    expect(usagesAvantLeRepos(undefined, h(3, 3))).toEqual({});
  });

  it("la scène donne sa vie sans requête : graine et archétype s'il est attaché au lieu, et son agenda", () => {
    const ville = { __v: 1 as const, seed: 99, population: 8000, zone: "ville" as const, wealth: "correcte" as const, biome: "temperate_deciduous_forest" as const, peoples: [], trades: [] };
    const agenda = [{ who: { entityId: "aubergiste" }, kind: "prison" as const, placeId: null, startsAt: 10 * 24, endsAt: null, reason: "arrêté·e" }];
    const scene = poserLaVie(emptyScene("auberge", { day: 10, hour: 8, minute: 0 }), { placeType: "inn", settlement: ville, workers: [{ entityId: "aubergiste" }], agenda });
    const vie = vieDansLaScene(scene, "aubergiste");
    expect(vie.archetype).toBeTruthy();
    expect(typeof vie.seed).toBe("number");
    expect(vie.conditions).toEqual([{ kind: "prison", from: { day: 10, hour: 0 } }]);
    expect(vieDansLaScene(scene, "inconnu")).toEqual({ agenda: [], conditions: [] });
  });
});
