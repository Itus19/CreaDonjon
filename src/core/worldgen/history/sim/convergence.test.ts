import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "../mondeEssai";
import { simulateHistory } from "../simulate";
import { COUCHES } from "./couches";
import { ecartDeLEtat, fenetreDeConvergence } from "./convergence";
import { indexerMonde } from "./monde";
import { runSimulation } from "./pas";
import type { SimEvent } from "./journal";
import { azgaarToAbstractWorld, zAzgaarExport } from "../../azgaar/import";
import { petiteCarteClimat } from "../../azgaar/petiteCarte";

const GRAINES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

describe("la fenêtre de convergence (pure)", () => {
  it("dure 15 % de l'âge du monde, 30 ans au moins ; sa seconde moitié est stricte ; le règlement prend au plus dix ans", () => {
    expect(fenetreDeConvergence(2000, 300)).toEqual({ debut: 1955, stricte: 1978, reglement: 1990 });
    expect(fenetreDeConvergence(2000, 100)).toEqual({ debut: 1970, stricte: 1985, reglement: 1990 });
    expect(fenetreDeConvergence(2000, 2000)).toEqual({ debut: 1700, stricte: 1850, reglement: 1990 });
  });
});

describe("tenir le présent de la carte (dix graines)", () => {
  it("l'état final a exactement les États, les maîtres des villes, les capitales et les populations de la carte", () => {
    for (const years of [300, 2_000]) {
      for (const seed of GRAINES) {
        const world = { ...MONDE_ESSAI, seed };
        const sim = runSimulation(world, { years });
        expect(ecartDeLEtat(world, sim.state, sim.monde)).toEqual([]);
        for (const site of world.sites) {
          const i = sim.monde.siteIds.indexOf(site.id);
          expect(sim.state.population.pop[i]).toBeCloseTo(site.settlement.population, 0);
        }
      }
    }
  });

  it("de même sur la petite carte importée d'Azgaar (villes hors carte comprises)", () => {
    const base = azgaarToAbstractWorld(zAzgaarExport.parse(petiteCarteClimat()));
    for (const years of [300, 2_000]) {
      for (const seed of GRAINES) {
        const world = { ...base, seed };
        const sim = runSimulation(world, { years });
        expect(ecartDeLEtat(world, sim.state, sim.monde)).toEqual([]);
      }
    }
  });

  it("en phase stricte, le nombre de villes mal tenues ne monte jamais d'une année à l'autre", () => {
    for (const seed of GRAINES) {
      const world = { ...MONDE_ESSAI, seed };
      const monde = indexerMonde(world);
      const { stricte } = fenetreDeConvergence(world.presentYear, 600);
      const due = monde.siteIds.map((id) => world.sites.find((s) => s.id === id)?.stateId ?? null);
      let avant = Infinity;
      runSimulation(world, {
        years: 600,
        onYear: (state, year) => {
          if (year < stricte) return;
          let mal = 0;
          monde.siteIds.forEach((_, i) => {
            if (monde.horsCarte[i]) return;
            const m = state.politique.maitre[i];
            if ((m < 0 ? null : state.states[m].id) !== due[i]) mal += 1;
          });
          expect(mal).toBeLessThanOrEqual(avant);
          avant = mal;
        },
      });
    }
  });

  it("aucune ville hors carte ne vit au présent, chacune a sa ruine datée ; chaque État hors carte a sa chute datée", () => {
    for (const seed of GRAINES) {
      const world = { ...MONDE_ESSAI, seed };
      const sim = runSimulation(world, { years: 2_000 });
      sim.monde.siteIds.forEach((id, i) => {
        if (!sim.monde.horsCarte[i]) return;
        expect(sim.state.sites[i].founded).toBe(false);
        if (sim.state.population.fondeeEn[i] !== null) expect(sim.journal.some((e) => e.kind === "ruin" && e.siteId === id)).toBe(true);
      });
      for (const s of sim.state.states) {
        if (!s.passe) continue;
        expect(s.mort).not.toBeNull();
        expect(sim.journal.some((e) => e.kind === "state_fall" && e.stateId === s.id && e.year === s.mort)).toBe(true);
      }
    }
  });

  it("chaque changement de maître du règlement final est un événement daté du journal", () => {
    const nomme = (e: SimEvent, siteId: string): boolean => {
      if ("siteIds" in e && Array.isArray(e.siteIds) && e.siteIds.includes(siteId)) return true;
      if ("siteId" in e && e.siteId === siteId) return true;
      return "capitalSiteId" in e && e.capitalSiteId === siteId;
    };
    let changements = 0;
    for (const seed of GRAINES) {
      const world = { ...MONDE_ESSAI, seed };
      const sim = runSimulation(world, { years: 2_000 });
      const { reglement } = fenetreDeConvergence(world.presentYear, 2_000);
      sim.state.politique.maitres.forEach((memoire, i) => {
        const id = sim.monde.siteIds[i];
        for (const [year, e] of memoire) {
          if (year < reglement || year === sim.startYear) continue;
          changements += 1;
          const nouveau = e >= 0 ? sim.state.states[e].id : null;
          // Un État qui naît ou qui tombe cette année date aussi les villes qu'il prend ou qu'il laisse.
          const date = sim.journal.some(
            (ev) => ev.year === year && (nomme(ev, id) || (ev.kind === "state_birth" && ev.stateId === nouveau) || (ev.kind === "state_fall" && memoire.some(([, x]) => x >= 0 && sim.state.states[x].id === ev.stateId))),
          );
          expect(date).toBe(true);
        }
      });
    }
    expect(changements).toBeGreaterThan(0);
  });

  it("la convergence coupée ne change rien au journal d'avant la fenêtre", () => {
    for (const seed of [1, 2, 3]) {
      const world = { ...MONDE_ESSAI, seed };
      const { debut } = fenetreDeConvergence(world.presentYear, 600);
      const avec = runSimulation(world, { years: 600 }).journal.filter((e) => e.year < debut && !("endYear" in e && (e.endYear === null || e.endYear >= debut)));
      const sans = runSimulation(world, { years: 600, couches: COUCHES.filter((c) => c !== "convergence") }).journal.filter(
        (e) => e.year < debut && !("endYear" in e && (e.endYear === null || e.endYear >= debut)),
      );
      expect(avec).toEqual(sans);
    }
  });

  it("la chronique rend les traités, ralliements et indépendances du règlement, causés `reglement`", () => {
    const c = simulateHistory({ ...MONDE_ESSAI, seed: 3 }, { years: 2_000, maxEvents: 5_000 });
    expect(c.events.every((e) => e.year <= c.presentYear)).toBe(true);
    const sim = runSimulation({ ...MONDE_ESSAI, seed: 3 }, { years: 2_000 });
    for (const e of sim.journal) if (e.kind === "treaty" || e.kind === "rallying" || e.kind === "independence") expect(e.cause?.kind).toBe("reglement");
  });
});
