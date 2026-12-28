import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "../mondeEssai";
import { simulateHistory } from "../simulate";
import { warLosers } from "../lineages";
import { chanceDeGuerre, demandeLaPaix, forceDe } from "./guerres";
import { runSimulation } from "./pas";
import type { WorldSimState } from "./etat";
import { indexerMonde, type MondeSim } from "./monde";

/** Les États voisins d'après les maîtres des villes vivantes (un lien relie une ville de l'un à une ville de l'autre). */
function voisins(state: WorldSimState, monde: MondeSim, a: number, b: number): boolean {
  const maitre = state.politique.maitre;
  for (let i = 0; i < maitre.length; i++) {
    if (maitre[i] !== a || !state.sites[i].founded) continue;
    for (const j of monde.voisins[i]) if (maitre[j] === b && state.sites[j].founded) return true;
  }
  return false;
}

describe("la force et la déclaration (pur)", () => {
  it("la force croît avec la population, le trésor et la stabilité", () => {
    expect(forceDe(10_000, 1, 1)).toBeCloseTo(200);
    expect(forceDe(10_000, 0, 1)).toBeCloseTo(100);
    expect(forceDe(10_000, 1, 0)).toBeCloseTo(140);
    expect(forceDe(10_000, -3, 1)).toBeCloseTo(100);
  });

  it("un État dix fois plus faible n'attaque pas sans rancune : c'est le fort qui déclare", () => {
    const faible = chanceDeGuerre({ forceA: 10, forceB: 100, rancune: 0, disette: false, relation: 0, expansionnisme: 1 });
    const fort = chanceDeGuerre({ forceA: 100, forceB: 10, rancune: 0, disette: false, relation: 0, expansionnisme: 1 });
    expect(faible.chance).toBeLessThan(fort.chance);
    expect(fort.cause).toBe("rapport_de_force");
    // Une rancune lourde change la donne.
    const rancunier = chanceDeGuerre({ forceA: 10, forceB: 100, rancune: 4, disette: false, relation: 0, expansionnisme: 1 });
    expect(rancunier.chance).toBeGreaterThan(fort.chance);
    expect(rancunier.cause).toBe("rancune");
  });

  it("de bonnes relations éloignent la guerre, l'hostilité la rapproche", () => {
    const base = { forceA: 50, forceB: 50, rancune: 0, disette: false, expansionnisme: 1 };
    expect(chanceDeGuerre({ ...base, relation: 0.5 }).chance).toBeLessThan(chanceDeGuerre({ ...base, relation: 0 }).chance);
    const hostile = chanceDeGuerre({ ...base, relation: -0.8 });
    expect(hostile.cause).toBe("hostilite");
  });

  it("V4-103 : la denrée altérée du voisin pousse à la guerre, et en est la cause quand rien ne pèse plus", () => {
    const base = { forceA: 50, forceB: 50, rancune: 0, disette: false, relation: 0, expansionnisme: 1 };
    const convoite = chanceDeGuerre({ ...base, convoitise: true });
    expect(convoite.chance).toBeGreaterThan(chanceDeGuerre(base).chance);
    expect(convoite.cause).toBe("convoitise");
    expect(chanceDeGuerre({ ...base, rancune: 4, convoitise: true }).cause).toBe("rancune");
  });

  it("un camp demande la paix las, ruiné, ou après huit ans", () => {
    expect(demandeLaPaix(0.2, 0.8, 1, 2)).toBe(false);
    expect(demandeLaPaix(0.9, 0.8, 1, 2)).toBe(true);
    expect(demandeLaPaix(0.5, 0.2, 1, 2)).toBe(true);
    expect(demandeLaPaix(0.1, 1, -1.5, 2)).toBe(true);
    expect(demandeLaPaix(0.1, 1, 1, 8)).toBe(true);
  });
});

describe("les guerres jouées (graines fixes)", () => {
  const GRAINES = [1, 2, 3, 4, 5, 6];

  it("jamais de guerre entre États sans frontière commune ; un vassal suit son suzerain ; une ville n'est occupée que pendant une guerre de son occupant", () => {
    let guerres = 0;
    for (const seed of GRAINES) {
      const monde = indexerMonde({ ...MONDE_ESSAI, seed });
      const vues = new Set<unknown>();
      runSimulation({ ...MONDE_ESSAI, seed }, {
        years: 600,
        onYear: (state, year) => {
          const g = state.guerres;
          for (const w of g.enCours) {
            if (vues.has(w)) continue;
            vues.add(w);
            if (w.imposee) continue;
            guerres += 1;
            expect(w.debut).toBe(year);
            // La frontière se lit sur la carte de l'année (une prise de la même année a pu la déplacer, mais pas la créer).
            expect(voisins(state, monde, w.chefs[0], w.chefs[1]) || voisins(state, monde, w.chefs[1], w.chefs[0]) || w.villesAuDebut.some((v) => v === 0)).toBe(true);
            for (const c of [0, 1] as const) {
              for (let v = 0; v < g.suzerain.length; v++) {
                if (g.suzerain[v] !== w.chefs[c] || !state.states[v].founded || v === w.chefs[1 - c]) continue;
                const autres = g.enCours.filter((x) => x !== w && [...x.chefs, ...x.allies[0], ...x.allies[1]].includes(v)).length;
                if (autres < 2) expect(w.allies[c]).toContain(v);
              }
            }
          }
          for (let i = 0; i < g.occupeePar.length; i++) {
            const o = g.occupeePar[i];
            if (o < 0) continue;
            expect(g.enCours.some((w) => w.chefs.includes(o) && w.occupees.includes(i))).toBe(true);
          }
        },
      });
    }
    expect(guerres).toBeGreaterThan(0);
  });

  it("V4-232 : une guerre inventée est vue dès l'année suivante par les couches qui passent avant elle ; aucune ville ne s'y enrichit, et la paix la referme", () => {
    let annees = 0;
    for (const seed of GRAINES) {
      const enGuerre = new Set<number>();
      let avant: number[] = [];
      let maitres: number[] = [];
      const sim = runSimulation({ ...MONDE_ESSAI, seed }, {
        years: 600,
        onYear: (state, year) => {
          // Les États en guerre au début de l'année, d'après les guerres qui couraient à la fin de la précédente.
          state.sites.forEach((_, i) => {
            const e = state.politique.maitre[i];
            if (maitres[i] !== e || !enGuerre.has(e) || avant[i] === 0) return;
            annees += 1;
            expect(state.economie.richesse[i], `${seed} ${year}`).toBeLessThanOrEqual(avant[i] + 1e-9);
          });
          enGuerre.clear();
          for (const w of state.guerres.enCours) {
            if (w.imposee) continue;
            for (const e of w.chefs) enGuerre.add(e);
            for (const cle of w.cles) expect(state.busy.get(cle)?.at(-1)).toEqual([w.debut, year + 1]);
          }
          avant = [...state.economie.richesse];
          maitres = [...state.politique.maitre];
        },
      });
      const imposees = new Set(sim.journal.flatMap((e) => (e.kind === "war" && e.imposed ? [e.year] : [])));
      const periodes = [...sim.state.busy.values()].flat();
      for (const e of sim.journal) if (e.kind === "war_end" && !imposees.has(e.warYear)) expect(periodes).toContainEqual([e.warYear, e.year]);
    }
    expect(annees).toBeGreaterThan(50);
  });

  it("V4-42 : deux guerres nées la même année entre les mêmes États : la paix de l'une ne referme pas la période de l'autre", () => {
    let seules = 0;
    for (const seed of GRAINES) {
      let jumelle: WorldSimState["guerres"]["enCours"][number] | null = null;
      runSimulation({ ...MONDE_ESSAI, seed }, {
        years: 600,
        onYear: (state, year) => {
          const { enCours } = state.guerres;
          if (jumelle && !enCours.includes(jumelle)) jumelle = null;
          const sienne = jumelle;
          if (sienne && !enCours.some((w) => w !== sienne && w.debut === sienne.debut)) {
            seules += 1;
            for (const cle of sienne.cles) expect(state.busy.get(cle)?.at(-1)).toEqual([sienne.debut, year + 1]);
          }
          const w = enCours.find((x) => !x.imposee && x.debut === year);
          if (jumelle || !w) return;
          jumelle = structuredClone(w);
          enCours.unshift(jumelle);
        },
      });
    }
    expect(seules).toBeGreaterThan(0);
  });

  it("une guerre perdue peut coûter des villes : la mémoire de la ville garde son nouveau maître à la date du siège", () => {
    let prises = 0;
    for (const seed of GRAINES) {
      const sim = runSimulation({ ...MONDE_ESSAI, seed }, { years: 800 });
      const indiceEtat = new Map(sim.state.states.map((s, e) => [s.id, e]));
      for (const ev of sim.journal) {
        if (ev.kind !== "town_taken") continue;
        prises += 1;
        const i = sim.monde.siteIds.indexOf(ev.siteId);
        expect(sim.state.politique.maitres[i]).toContainEqual([ev.year, indiceEtat.get(ev.toStateId)]);
      }
    }
    expect(prises).toBeGreaterThan(0);
  });

  it("une paix blanche ne cède aucune ville ; chaque paix suit sa guerre, écrite une fois", () => {
    for (const seed of GRAINES) {
      const { journal } = runSimulation({ ...MONDE_ESSAI, seed }, { years: 600 });
      const paix = journal.flatMap((e) => (e.kind === "war_end" ? [e] : []));
      for (const p of paix) {
        if (p.winner === null) {
          expect(p.siteIds).toEqual([]);
          expect(p.tribute).toBe(false);
        }
        expect(journal.some((e) => e.kind === "war" && e.year === p.warYear && e.attackers.join() === p.attackers.join() && e.defenders.join() === p.defenders.join())).toBe(true);
      }
    }
  });

  it("les lignées lisent les vrais vaincus : une usurpation « après une guerre perdue » suit une paix où l'État a perdu", () => {
    let vues = 0;
    for (const seed of GRAINES) {
      const c = simulateHistory({ ...MONDE_ESSAI, seed }, { years: 600, plafond: 5_000 });
      for (const e of c.lineages.events) {
        if (e.kind !== "usurpation" || e.afterWarYear === null) continue;
        vues += 1;
        expect(c.events.some((p) => p.kind === "war_end" && p.year === e.afterWarYear && warLosers(p).includes(e.stateId))).toBe(true);
      }
    }
    expect(vues).toBeGreaterThan(0);
  });

  it("la durée compte : à graines égales, 2 000 ans donnent plus de paix et de villes prises que 300", () => {
    const compte = (years: number) => {
      let paix = 0;
      let prises = 0;
      for (const seed of GRAINES) {
        const { journal } = runSimulation({ ...MONDE_ESSAI, seed }, { years });
        paix += journal.filter((e) => e.kind === "war_end").length;
        prises += journal.filter((e) => e.kind === "town_taken").length;
      }
      return { paix, prises };
    };
    const court = compte(300);
    const long = compte(2_000);
    expect(long.paix).toBeGreaterThan(court.paix);
    expect(long.prises).toBeGreaterThan(court.prises);
  });
});
