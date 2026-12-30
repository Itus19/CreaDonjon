import { describe, expect, it } from "vitest";
import { FAMILLES_NEGOCIEES } from "../../approvisionnement";
import { grandMonde } from "../grandMondeEssai";
import type { HistoryEvent } from "../simulate";
import { stepApprovisionnement } from "./approvisionnement";
import type { Cause } from "./journal";
import { convoisDuPresent, diplomatieInitiale } from "./pactes";
import { avancerDesAnnees, runSimulation } from "./pas";
import { travailPolitique } from "./politique";
import { depuisInstantane, versInstantane } from "./instantane";
import { zHistoryPresent } from "../../../schemas/blocks/historySummary";
import { presentDeLaSimulation } from "./resume";

const GRAIN = FAMILLES_NEGOCIEES.indexOf("grain");
const FER = FAMILLES_NEGOCIEES.indexOf("iron");

/** L'État `a` manque de fer dans sa capitale ; une ville de l'État `b`, à deux liens de là, en a de reste. */
function deuxEtats() {
  const { state, monde } = runSimulation({ ...grandMonde(), diplomatie: "simple" }, { years: 50 });
  state.diplomatie = diplomatieInitiale();
  state.bandes = [];
  const tp = travailPolitique(state, monde);
  tp.guerre.fill(0);
  state.guerres.suzerain.fill(-1);
  state.guerres.occupeePar.fill(-1);
  state.guerres.rancunes = state.guerres.rancunes.map(() => []);
  state.recoltes.famineDebut.fill(null);
  state.recoltes.indice.fill(1);
  state.catastrophes.portAbimeJusqua.fill(null);
  for (const l of state.politique.relation) l.fill(0.2);
  const maitre = state.politique.maitre;
  const vivantes = tp.capitale.length ? [...tp.capitale].map((c, e) => ({ c, e })).filter(({ c, e }) => c >= 0 && state.states[e]!.founded) : [];
  let trouve: { a: number; b: number; route: [number, number, number] } | null = null;
  for (const { c, e } of vivantes) for (const x of monde.voisins[c]!) for (const y of monde.voisins[x]!) if (!trouve && y !== c && !monde.voisins[c]!.includes(y) && [x, y].every((i) => state.sites[i]!.founded)) trouve = { a: e, b: vivantes.find((v) => v.e !== e)!.e, route: [c, x, y] };
  const { a, b, route } = trouve!;
  maitre[route[1]] = a;
  maitre[route[2]] = b;
  // Trop loin pour que les marchands suffisent, et une seule route qui vaille.
  const surLaRoute = (i: number, j: number) => route.includes(i) && route.includes(j);
  (monde as { voisinsKm: readonly (readonly number[])[] }).voisinsKm = monde.voisins.map((l, i) => l.map((j) => (surLaRoute(i, j) ? 300 : 5_000)));
  for (const s of monde.soldes) s.fill(0);
  monde.soldes[FER]!.fill(-2);
  monde.soldes[FER]![route[2]] = 2;
  state.economie.tresor[a] = 5;
  state.economie.tresor[b] = 1;
  const vus: { event: HistoryEvent; cause?: Cause }[] = [];
  const passer = (annees = 1) => {
    for (let k = 0; k < annees; k++) stepApprovisionnement(state, ++state.year, 777, monde, tp, (event, cause) => vus.push({ event, ...(cause ? { cause } : {}) }));
  };
  const siens = () => vus.filter((v) => "stateIds" in v.event && v.event.stateIds?.[0] === state.states[a]!.id).map((v) => v.event);
  const derniere = () => siens().filter((e) => e.kind === "pact_broken").at(-1);
  return { state, monde, tp, a, b, route, passer, siens, derniere, S: state.states.length };
}

describe("l'accord d'approvisionnement (V4-279)", () => {
  it("qui manque de fer signe avec qui en a de reste, et paie chaque année", () => {
    const m = deuxEtats();
    m.passer(2);
    expect(m.siens()).toMatchObject([{ kind: "pact_signed", pact: "supply", family: "iron", payment: "coin", stateIds: [m.state.states[m.a]!.id, m.state.states[m.b]!.id] }]);
    expect(m.state.diplomatie!.pactes.find((p) => p.membres[0] === m.a)!.convoi!.route).toEqual(m.route);
    const avant = m.state.economie.tresor[m.a]!;
    m.passer();
    expect(m.state.economie.tresor[m.a]!).toBeLessThan(avant);
    expect(convoisDuPresent(m.state, m.monde).supplies.length).toBeGreaterThan(0);
  });

  it("chaque fermeture de la route le rompt, avec sa cause et le lien coupé", () => {
    const cas: [string, (m: ReturnType<typeof deuxEtats>) => void][] = [
      ["road_war", (m) => (m.tp.guerre[m.a * m.S + m.b] = m.tp.guerre[m.b * m.S + m.a] = 1)],
      ["embargo", (m) => (m.state.politique.relation[m.a]![m.b] = m.state.politique.relation[m.b]![m.a] = -0.8)],
      ["siege", (m) => (m.state.guerres.occupeePar[m.route[1]] = 0)],
      ["road_lost", (m) => (m.state.sites[m.route[1]]!.founded = false)],
      ["source_lost", (m) => (m.state.politique.maitre[m.route[2]] = m.a)],
      ["member_gone", (m) => ([m.state.states[m.b]!.founded, m.state.states[m.b]!.mort] = [false, m.state.year])],
      ["band", (m) => m.state.bandes!.push({ id: "bande:1:x", genre: "brigands", naissance: 1, cause: "ruine", because: [], origine: m.route[1], etat: null, liens: [m.route[2]], effectif: 5_000, effectifMax: 5_000, butin: 0, graine: 1, sansContrat: 0, chefs: 0 })],
    ];
    for (const [raison, couper] of cas) {
      const m = deuxEtats();
      m.passer(2);
      couper(m);
      m.passer();
      expect(m.derniere(), raison).toMatchObject({ reason: raison, ended: true, family: "iron" });
      expect(m.state.diplomatie!.ruptures.some((r) => r.acheteur === m.a && r.raison === raison), raison).toBe(true);
    }
  });

  it("deux ans sans payer le rompent, et le vendeur s'en souvient", () => {
    const m = deuxEtats();
    m.passer(2);
    m.state.monnaie = undefined;
    m.state.economie.tresor[m.a] = -1.5;
    m.passer(2);
    expect(m.derniere()).toMatchObject({ reason: "unpaid" });
    expect(m.state.guerres.rancunes[m.b]!.some((r) => r.contre === m.a && r.source.startsWith("pact_broken"))).toBe(true);
  });

  it("le grain livré remplit les greniers ; une mauvaise récolte chez le vendeur, et il garde le sien", () => {
    const m = deuxEtats();
    m.monde.soldes[FER]!.fill(0);
    m.monde.soldes[GRAIN]!.fill(-2);
    m.monde.soldes[GRAIN]![m.route[2]] = 2;
    m.state.recoltes.stock[m.route[2]] = 100_000;
    m.passer(2);
    const avant = m.state.recoltes.stock[m.route[0]]!;
    m.passer();
    expect(m.state.recoltes.stock[m.route[0]]!).toBeGreaterThan(avant);
    m.state.recoltes.indice[m.route[2]] = 0.4;
    m.passer();
    expect(m.derniere()).toMatchObject({ reason: "bad_harvest", family: "grain" });
    expect(m.state.guerres.rancunes[m.a]!.some((r) => r.contre === m.b)).toBe(true);
  });

  it("qui n'a rien à donner n'obtient rien", () => {
    const m = deuxEtats();
    m.state.economie.tresor[m.a] = -1.5;
    m.passer(10);
    expect(m.siens()).toEqual([]);
  });

  it("dans l'histoire : le présent se relit, l'instantané les garde, et un instantané d'avant se reprend", () => {
    const monde = { ...grandMonde(), diplomatie: "alive" as const };
    const s = runSimulation(monde, { years: 300, instantane: true });
    const present = zHistoryPresent.parse(JSON.parse(JSON.stringify(presentDeLaSimulation(s, monde))));
    const convois = convoisDuPresent(s.state, s.monde);
    expect(present.supplies ?? []).toEqual(convois.supplies);
    expect(present.brokenSupplies ?? []).toEqual(convois.brokenSupplies);
    const lu = depuisInstantane(versInstantane(s.instantane!));
    delete (lu.diplomatie as { ruptures?: unknown }).ruptures;
    expect(avancerDesAnnees(lu, monde, 2).state.diplomatie!.ruptures).toBeDefined();
  });
});
