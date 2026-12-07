import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "../mondeEssai";
import type { WorldSimState } from "./etat";
import { avancerDesAnnees, avancerDUnAn, runSimulation } from "./pas";
import { arrondi3, depuisInstantane, versInstantane, zSimSnapshot } from "./instantane";
import { IMPORTANCE_PUBLIQUE, visibiliteApres, type SimEvent } from "./journal";
import { grandMonde } from "../grandMondeEssai";

describe("après le présent (V3.2-196) : avancerDUnAn", () => {
  const sim = runSimulation(MONDE_ESSAI, { years: 300, instantane: true });
  const present = sim.instantane!;

  it("donne la même année que si l'histoire avait continué un an de plus sans convergence", () => {
    let apresUnAn: WorldSimState | null = null;
    const suite = runSimulation(MONDE_ESSAI, {
      years: 300,
      instantane: true,
      anneesApres: 1,
      onYear: (state, year) => {
        if (year === present.presentYear) apresUnAn = structuredClone(state);
      },
    });
    const { state, events } = avancerDUnAn(present, MONDE_ESSAI, present.presentYear);
    expect(state.year).toBe(present.presentYear + 1);
    expect(state).toEqual(apresUnAn);
    const debut = suite.journalAuPresent!;
    expect(events).toEqual(suite.journal.slice(debut, debut + events.length));
  });

  it("ne modifie pas l'instantané reçu", () => {
    const avant = structuredClone(present);
    avancerDUnAn(present, MONDE_ESSAI, present.presentYear);
    expect(present).toEqual(avant);
  });

  it("refuse une année qui n'est pas la suivante", () => {
    expect(() => avancerDUnAn(present, MONDE_ESSAI, present.presentYear + 3)).toThrow(RangeError);
  });
});

describe("l'instantané (V3.2-196)", () => {
  const sim = runSimulation(MONDE_ESSAI, { years: 300, instantane: true });
  const ecrit = versInstantane(sim.instantane!);

  it("se relit tel qu'écrit : passer par la base (JSON) ne change pas l'année suivante", () => {
    const relu = JSON.parse(JSON.stringify(ecrit)) as unknown;
    const a = avancerDUnAn(depuisInstantane(ecrit), MONDE_ESSAI, ecrit.derniereAnnee + 1);
    const b = avancerDUnAn(depuisInstantane(zSimSnapshot.parse(relu)), MONDE_ESSAI, ecrit.derniereAnnee + 1);
    expect(b).toEqual(a);
    expect(versInstantane(depuisInstantane(ecrit))).toEqual(ecrit);
  });

  it("garde la dernière année simulée", () => {
    expect(ecrit.derniereAnnee).toBe(MONDE_ESSAI.presentYear - 1);
  });

  it("arrondit à trois chiffres utiles, sans toucher aux entiers", () => {
    expect([arrondi3(0.123456), arrondi3(12.3456), arrondi3(12345.678), arrondi3(1999), arrondi3(-0.0004)]).toEqual([0.123, 12.3, 12346, 1999, 0]);
  });
});

describe("une absence de dix ans sur un monde de la taille d'Anteau (V3.2-196)", () => {
  const monde = grandMonde();
  const sim = runSimulation(monde, { years: 300, instantane: true });
  const present = depuisInstantane(versInstantane(sim.instantane!));
  const { state, events } = avancerDesAnnees(present, monde, 10);

  it("produit des catastrophes, des migrations et des guerres avec effets", () => {
    const genres = new Set(events.map((e) => e.kind));
    expect([...genres].some((g) => ["flood", "storm", "earthquake", "fire", "locusts", "epidemic", "famine", "drought"].includes(g))).toBe(true);
    expect(genres.has("exodus") || state.population.pop.some((p, i) => Math.abs(p - present.population.pop[i]) > 0.2 * Math.max(1, present.population.pop[i]))).toBe(true);
    expect(genres.has("war") || genres.has("war_end")).toBe(true);
    // Une guerre a des effets : des villes changent de maître pendant l'absence.
    expect(state.politique.maitre.some((e, i) => e !== present.politique.maitre[i])).toBe(true);
    expect(state.year).toBe(present.year + 10);
  });

  it("dix fois un an donne la même chose que dix ans d'un coup", () => {
    let pas = present;
    const tous = [];
    for (let k = 0; k < 10; k++) {
      const r = avancerDUnAn(pas, monde, pas.year);
      pas = r.state;
      tous.push(...r.events);
    }
    expect(pas).toEqual(state);
    expect(tous).toEqual(events);
  });

  it("une guerre lointaine et mineure reste au MJ ; ce qui touche l'État du personnage se sait", () => {
    const guerre: SimEvent = { kind: "war", year: 1205, endYear: 1206, attackers: ["s-1"], defenders: ["s-2"], name: null, imposed: false, importance: 4 };
    expect(visibiliteApres(guerre, { etat: "s-5", villesConnuesProches: new Set() })).toBe("gm");
    expect(visibiliteApres(guerre, { etat: "s-2", villesConnuesProches: new Set() })).toBe("public");
    expect(visibiliteApres({ ...guerre, importance: IMPORTANCE_PUBLIQUE }, { etat: null, villesConnuesProches: new Set() })).toBe("public");
    const incendie: SimEvent = { kind: "fire", year: 1203, siteId: "b-40", deathShare: 0.01, wealthLoss: 0.1, importance: 2 };
    expect(visibiliteApres(incendie, { etat: null, villesConnuesProches: new Set(["b-40"]) })).toBe("public");
  });
});
