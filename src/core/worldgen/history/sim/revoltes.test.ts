import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "../mondeEssai";
import { simulateHistory } from "../simulate";
import { indexerMonde } from "./monde";
import { runSimulation } from "./pas";

const GRAINES = [1, 2, 3, 4, 5, 6];
const CAUSES = ["conquete", "effondrement", "annexion", "union"];

describe("révoltes, sécessions, effondrements (graines fixes)", () => {
  it("après une sécession, le nouvel État a une capitale qu'il tient et des voisins", () => {
    let secessions = 0;
    for (const seed of GRAINES) {
      const monde = indexerMonde({ ...MONDE_ESSAI, seed });
      runSimulation({ ...MONDE_ESSAI, seed }, {
        years: 2_000,
        onYear: (state, year) => {
          state.states.forEach((etat, e) => {
            if (!etat.passe || etat.naissance !== year || year === state.startYear) return;
            secessions += 1;
            const capitale = monde.siteIds.indexOf(etat.capitales[0][1]);
            expect(state.politique.maitre[capitale]).toBe(e);
            expect(state.sites[capitale].founded).toBe(true);
            // Il est né des villes d'un autre État : il a des voisins (une de ses villes est reliée à une ville d'un autre État).
            const maitre = state.politique.maitre;
            const voisin = maitre.some((m, i) => m === e && monde.voisins[i].some((j) => maitre[j] >= 0 && maitre[j] !== e && state.sites[j].founded));
            expect(voisin).toBe(true);
          });
        },
      });
    }
    expect(secessions).toBeGreaterThan(0);
  });

  it("un État peut disparaître ; un royaume disparu garde ses dates, sa cause, ses capitales et ses villes à son sommet", () => {
    let chutes = 0;
    for (const seed of GRAINES) {
      const c = simulateHistory({ ...MONDE_ESSAI, seed }, { years: 2_000, plafond: 5_000 });
      for (const s of c.pastStates) {
        if (s.endYear === null) continue;
        chutes += 1;
        expect(s.foundedYear).not.toBeNull();
        expect(s.endYear).toBeGreaterThanOrEqual(s.foundedYear ?? Infinity);
        expect(CAUSES).toContain(s.endCause);
        expect(s.capitals.length).toBeGreaterThan(0);
        expect(s.peakSiteIds.length).toBeGreaterThan(0);
        expect(c.events.some((e) => e.kind === "state_fall" && e.stateId === s.id && e.year === s.endYear)).toBe(true);
      }
    }
    expect(chutes).toBeGreaterThan(0);
  });

  it("les États de la carte ne disparaissent jamais (ils doivent exister au présent)", () => {
    for (const seed of GRAINES) {
      const { state } = runSimulation({ ...MONDE_ESSAI, seed }, { years: 2_000 });
      for (const s of state.states) if (!s.passe) expect(s.mort).toBeNull();
    }
  });

  it("la durée compte : à graines égales, 2 000 ans donnent plus de guerres, de royaumes disparus et de sécessions que 300", () => {
    const compte = (years: number) => {
      let guerres = 0;
      let chutes = 0;
      let secessions = 0;
      for (const seed of GRAINES) {
        const { journal } = runSimulation({ ...MONDE_ESSAI, seed }, { years });
        guerres += journal.filter((e) => e.kind === "war_end").length;
        chutes += journal.filter((e) => e.kind === "state_fall").length;
        secessions += journal.filter((e) => e.kind === "state_birth" && e.fromStateId !== null).length;
      }
      return { guerres, chutes, secessions };
    };
    const court = compte(300);
    const long = compte(2_000);
    expect(long.guerres).toBeGreaterThan(court.guerres);
    expect(long.chutes).toBeGreaterThan(court.chutes);
    expect(long.secessions).toBeGreaterThan(court.secessions);
  });
});
