import { describe, expect, it } from "vitest";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { Marche } from "../economie/prix";
import { FAMILLES_DE_DENREES } from "../economie/familles";
import { marcheAvecPassages } from "../economie/passages";
import { eventPhrase, eventsAt, eventsOfWeek, villeDEvenements } from "./events";
import { attachedPeople, ATTACHED_MAX } from "./occupants";
import { passageEnCours, SEMAINES_PAR_AN, type PassageDeVille } from "./passages";

const presentDeBase = { food_factor: 1, wars: [], occupied: false } as unknown as NonNullable<SettlementBlockData["history_present"]>;
const ville = (passages?: PassageDeVille[], seed = 123): SettlementBlockData => ({
  __v: 1,
  seed,
  population: 8_000,
  zone: "ville",
  wealth: "correcte",
  biome: "grassland",
  peoples: [{ key: "human", share: 100 }],
  trades: [{ key: "farmer", share: 50 }],
  history_present: { ...presentDeBase, ...(passages ? { passages } : {}) },
});
const calme = { stability: 0, grip: 0, legitimacy: 0, cohesion: 0, prosperity: 0, crime: 0, corruption: 0 };

describe("la semaine d'un passage au calendrier (V4-215)", () => {
  it("tombe une seule fois par an, chaque année, quelle que soit la longueur de l'année", () => {
    for (const longueur of [300, 336, 360, 365, 400]) {
      for (const decalage of [0, 17.3, 200]) {
        for (const s of [0, 7, 30, 51]) {
          const semaines = Math.floor((longueur * 10) / 7);
          const vues = Array.from({ length: semaines }, (_, w) => w).filter((w) => passageEnCours([s], w * 7 + 3, { longueur, decalage }));
          expect(Math.abs(vues.length - 10)).toBeLessThanOrEqual(1);
          for (let k = 1; k < vues.length; k++) expect(Math.abs((vues[k] - vues[k - 1]) * 7 - longueur)).toBeLessThan(7);
        }
      }
    }
    expect(SEMAINES_PAR_AN).toBe(52);
  });

  it("sans semaines, il dure ; regardées quatre à quatre, les semaines le voient aussi", () => {
    expect(passageEnCours(null, 999)).toBe(true);
    const vus = Array.from({ length: 13 }, (_, k) => passageEnCours([20], k * 28, undefined, 4)).filter(Boolean);
    expect(vus).toHaveLength(1);
  });
});

describe("la ville pendant un passage", () => {
  const foire = ville([{ genre: "foire", weeks: [20], from: null }]);
  const semaineDeFoire = Array.from({ length: 53 }, (_, w) => w).find((w) => passageEnCours([20], w * 7))!;
  const compte = (s: SettlementBlockData, w: number, cle: string) => eventsOfWeek(villeDEvenements(s), calme, w).filter((e) => e.key === cle).length;

  it("la foire a lieu sa semaine, une fois, et jamais une autre", () => {
    const semaines = Array.from({ length: 52 }, (_, w) => w).filter((w) => compte(foire, w, "foire") > 0);
    expect(semaines).toEqual([semaineDeFoire]);
    expect(compte(foire, semaineDeFoire, "foire")).toBe(1);
    // Une ville dont on sait qu'elle n'en a pas n'en tire pas ; une histoire plus ancienne garde le tirage.
    expect(Array.from({ length: 300 }, (_, w) => compte(ville([]), w, "foire")).every((n) => n === 0)).toBe(true);
    expect(Array.from({ length: 300 }, (_, w) => compte(ville(), w, "foire")).some((n) => n > 0)).toBe(true);
  });

  it("les réfugiés arrivent une fois par mois tant que dure le fléau, et l'on sait d'où", () => {
    const accueil = ville([{ genre: "refugies", weeks: null, from: "Ostral" }]);
    const venues = Array.from({ length: 40 }, (_, w) => eventsOfWeek(villeDEvenements(accueil), calme, w)).flat().filter((e) => e.key === "refugies");
    expect(venues).toHaveLength(10);
    expect(eventPhrase(venues[0])).toContain("Ostral");
  });

  it("à l'auberge, plus de monde et des gens de foire ; le reste de l'année, les mêmes qu'avant", () => {
    const auberge = { key: "auberge", type: "inn" as const };
    const jours = (w: number) => Array.from({ length: 7 }, (_, d) => w * 7 + d);
    const passants = (s: SettlementBlockData, w: number) => new Set(jours(w).flatMap((d) => attachedPeople(s, auberge, d).filter((o) => o.role === "passing").map((o) => `${o.seed}:${o.archetype}`)));
    let avec = 0;
    let sans = 0;
    const metiers = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const f = ville([{ genre: "foire", weeks: [20], from: null }], seed);
      avec += passants(f, semaineDeFoire).size;
      sans += passants(ville([], seed), semaineDeFoire).size;
      for (const x of passants(f, semaineDeFoire)) metiers.add(x.split(":")[1]);
      expect(passants(f, semaineDeFoire + 3)).toEqual(passants(ville([], seed), semaineDeFoire + 3));
      for (const d of jours(semaineDeFoire)) expect(attachedPeople(f, auberge, d).length).toBeLessThanOrEqual(ATTACHED_MAX + 4);
    }
    expect(avec).toBeGreaterThan(sans * 1.5);
    expect(metiers.has("saltimbanque")).toBe(true);
  });

  it("la foule d'une foire attire les voleurs à la tire", () => {
    const vols = (s: SettlementBlockData) => Array.from({ length: 7 * 24 }, (_, h) => eventsAt(villeDEvenements(s), calme, semaineDeFoire * 7 + Math.floor(h / 24), h % 24)).flat().filter((e) => e.key === "vol_a_la_tire").length;
    let avec = 0;
    let sans = 0;
    for (let seed = 1; seed <= 30; seed++) {
      avec += vols(ville([{ genre: "foire", weeks: [20], from: null }], seed));
      sans += vols(ville([], seed));
    }
    expect(avec).toBeGreaterThan(sans * 1.4);
  });
});

describe("le marché pendant un passage", () => {
  const cote = (niveau: "penurie" | "rare" | "ordinaire", facteur: number, raison: "manque" | "famine" | null) => ({ niveau, facteur, raison });
  const marche = { ...Object.fromEntries(FAMILLES_DE_DENREES.map((f) => [f, cote("ordinaire", 1, null)])), spices: cote("penurie", 3, "manque"), cloth: cote("rare", 1.5, "manque"), grain: cote("penurie", 3, "famine"), fish: cote("rare", 1.5, "manque") } as Marche;

  it("la foire fait gagner un cran à ce qui manque, sauf à la famine", () => {
    const m = marcheAvecPassages(marche, new Set(["foire"]));
    expect(m.spices).toEqual({ niveau: "rare", facteur: 1.5, raison: "manque" });
    expect(m.cloth).toEqual({ niveau: "ordinaire", facteur: 1, raison: null });
    expect(m.grain).toEqual(marche.grain);
  });

  it("les réfugiés font monter ce qui se mange, dans la limite du facteur", () => {
    const m = marcheAvecPassages(marche, new Set(["refugies"]));
    expect(m.meat.facteur).toBeCloseTo(1.1);
    expect(m.cloth).toEqual(marche.cloth);
    expect(m.grain.facteur).toBe(3);
  });
});
