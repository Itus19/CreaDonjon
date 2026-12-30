import { describe, expect, it } from "vitest";
import { DROIT_COMMUN, LIGUES, type GenreDeCorps } from "../../corps";
import { CLES_D_INSTITUTIONS } from "../../societe";
import { grandMonde } from "../grandMondeEssai";
import type { HistoryEvent } from "../simulate";
import type { CorpsSim } from "./corps";
import { stepDroit } from "./droit";
import type { Cause } from "./journal";
import { droitCommun, usagesCommuns } from "./maisons";
import { diplomatieInitiale, routesOuvertes } from "./pactes";
import { runSimulation } from "./pas";
import { travailPolitique } from "./politique";

const TEMPLE = CLES_D_INSTITUTIONS.indexOf("temple_order");

/** Quatre États vivants que rien n'oppose et que rien n'unit. */
function essai() {
  const { state, monde } = runSimulation(grandMonde(), { years: 50 });
  const tp = travailPolitique(state, monde);
  state.diplomatie = diplomatieInitiale();
  state.year = state.startYear + 1000;
  state.societe!.villes = monde.siteIds.map(() => []);
  state.guerres.suzerain.fill(-1);
  state.guerres.occupeePar.fill(-1);
  state.guerres.dernierePaix = state.states.map(() => state.states.map(() => null));
  state.guerres.rancunes = state.states.map(() => []);
  for (const l of state.politique.relation) l.fill(0);
  tp.guerre.fill(0);
  tp.enGuerre.fill(0);
  const etats = state.states.flatMap((s, e) => (s.founded && s.mort === null && tp.capitale[e]! >= 0 ? [e] : [])).slice(0, 4);
  for (const e of etats) [tp.pop[e], state.economie.tresor[e], state.states[e]!.stabilite] = [10_000, 1, 0.7];
  tp.pop[etats[1]!] = 40_000;
  // Une seule foi, celle de tous ces trônes.
  state.religions = { ids: ["foi-0"], noms: ["La Flamme"], parent: [-1], racine: [0], ecarts: [[]], motif: [-1], naissance: [null], mort: [null], organisee: [1], capacite: 2, parts: monde.siteIds.flatMap(() => [1, 0]), religionDEtat: state.states.map((_, e) => (etats.includes(e) ? 0 : -1)) };
  const vus: { event: HistoryEvent; cause?: Cause }[] = [];
  const emit = (event: HistoryEvent, cause?: Cause) => void vus.push({ event, ...(cause ? { cause } : {}) });
  const passer = (annees = 5) => {
    for (let k = 0; k < annees; k++) stepDroit(state, ++state.year, 777 + state.year, monde, tp, emit);
  };
  const siege = (e: number) => tp.capitale[e]!;
  const corps = (genre: GenreDeCorps, x: Partial<CorpsSim> = {}): CorpsSim => ({ id: `body_founded:1:${genre}:x`, genre, siege: siege(etats[0]!), depuis: 1, maisons: etats.map(siege), foi: 0, etat: -1, ...x });
  const de = (genre: GenreDeCorps) => state.diplomatie!.corps.find((c) => c.genre === genre);
  return { state, monde, tp, etats, vus, passer, siege, corps, de, fins: () => vus.map((v) => v.event).filter((e) => e.kind === "body_ended") };
}
type Monde = ReturnType<typeof essai>;
const poser = (m: Monde, ...c: CorpsSim[]) => m.state.diplomatie!.corps.push(...c);
const oter = (m: Monde, genre: GenreDeCorps) => (m.state.diplomatie!.corps = m.state.diplomatie!.corps.filter((c) => c.genre !== genre));
const paix = (m: Monde, a: number, b: number, year: number) => (m.state.guerres.dernierePaix[a]![b] = m.state.guerres.dernierePaix[b]![a] = year);

/** De chaque assemblée : ce qui la fait naître, ce qui la finit, et la raison dite. */
const CAS: [GenreDeCorps, (m: Monde) => void, (m: Monde) => void, string][] = [
  ["sanctuary_peace", (m) => poser(m, m.corps("brotherhood")), (m) => oter(m, "brotherhood"), "shrine_fallen"],
  ["gods_truce", (m) => { poser(m, m.corps("church")); const [a, b, c] = m.etats as [number, number, number]; for (const [x, y] of [[a, b], [a, c], [b, c]] as const) paix(m, x, y, m.state.year - 10); }, (m) => oter(m, "church"), "church_fallen"],
  ["diet", (m) => poser(m, m.corps("federation", { membres: m.etats.slice(0, 3), pacte: "p", depuis: m.state.year - 30 })), (m) => oter(m, "federation"), "pact_lost"],
  ["congress", (m) => { const [a, b, c, d] = m.etats as [number, number, number, number]; for (const x of [b, c, d]) paix(m, a, x, m.state.year); }, (m) => (m.state.states[m.etats[1]!]!.stabilite = 0.2), "guarantor_weak"],
  ["arbitration", (m) => { const [a, ...autres] = m.etats as [number, ...number[]]; m.state.societe!.villes[m.siege(a)] = [[TEMPLE, 1, 1, 0]]; for (const x of autres) m.state.politique.relation[a]![x] = m.state.politique.relation[x]![a] = 0.5; }, (m) => (m.tp.enGuerre[m.etats[0]!] = 1), "arbiter_at_war"],
];

describe("le droit commun et ses assemblées (V4-279, spec §3.6)", () => {
  it.each(CAS)("%s : naît de sa condition, retient la guerre entre ses membres, et finit avec son garant", (genre, naitre, defaire, raison) => {
    const rien = essai();
    rien.passer(60);
    expect(rien.vus).toEqual([]);

    const m = essai();
    naitre(m);
    for (let k = 0; k < 40 && !m.de(genre); k++) m.passer(genre === "congress" ? 1 : 5);
    const c = m.de(genre);
    expect(c?.membres?.length).toBeGreaterThanOrEqual(3);
    const [a, b] = c!.membres as [number, number];
    expect(droitCommun(m.state, a, b)).toBe(DROIT_COMMUN[genre]!.guerre);
    expect(usagesCommuns(m.state, a, b)).toBe(DROIT_COMMUN[genre]!.usages);
    expect(droitCommun(m.state, a, m.state.states.length)).toBe(1);
    defaire(m);
    m.passer();
    expect(m.fins()).toMatchObject([{ body: genre, reason: raison }]);
    expect(droitCommun(m.state, a, b)).toBe(1);
  });

  it("qui met la main sur le sanctuaire a tous les autres contre lui", () => {
    const m = essai();
    poser(m, m.corps("brotherhood"));
    m.passer();
    const [, b, c, d] = m.etats as [number, number, number, number];
    m.state.guerres.occupeePar[m.de("sanctuary_peace")!.siege] = b;
    m.passer(3);
    for (const e of [c, d]) {
      expect(m.state.guerres.rancunes[e]!.filter((r) => r.contre === b)).toHaveLength(1);
      expect(m.state.politique.relation[e]![b]).toBeLessThan(0);
    }
    expect(m.state.guerres.rancunes[b]).toEqual([]);
  });

  it("sous la trêve des dieux, les marchands passent malgré les guerres des autres", () => {
    const m = essai();
    expect(routesOuvertes(m.state)).toBeNull();
    poser(m, m.corps("gods_truce", { membres: m.etats }));
    expect(routesOuvertes(m.state)![m.etats[0]! * m.state.states.length + m.etats[1]!]).toBe(1);
  });

  it("toute assemblée est un corps à membres, que le pas des maisons laisse tranquille", () => {
    for (const g of Object.keys(DROIT_COMMUN) as GenreDeCorps[]) expect(LIGUES.has(g)).toBe(true);
  });
});
