import { describe, expect, it } from "vitest";
import { zHistoryPresent } from "../../../schemas/blocks/historySummary";
import { deriveSeed } from "../../seed";
import { grandMonde } from "../grandMondeEssai";
import type { HistoryEvent } from "../simulate";
import { simulateHistory } from "../simulate";
import { chronicleToTimelineEntries } from "../timeline";
import { histoireDe } from "../histoire";
import { stepDiplomatie } from "./diplomatie";
import { depuisInstantane, versInstantane } from "./instantane";
import { eventId, idOf, type Cause, type SimEvent } from "./journal";
import { diplomatieInitiale, pactesDuPresent } from "./pactes";
import { avancerDesAnnees, runSimulation } from "./pas";
import { travailPolitique } from "./politique";
import { presentDeLaSimulation } from "./resume";

/** Les faits que cite une cause. */
const sources = (cause: Cause | undefined): string[] => (cause && "because" in cause ? [...cause.because] : []);

const route = grandMonde();
const base = { ...route, links: [...route.links, ...route.sites.slice(12).map((site, k) => ({ a: route.sites[k]!.id, b: site.id, distanceKm: 40, kind: "road" as const }))] };
const mondes = Array.from({ length: 4 }, (_, k) => ({ ...base, seed: deriveSeed(base.seed, "diplomatie", k), diplomatie: "alive" as const }));
const longues = mondes.map((m) => runSimulation(m, { years: 700 }));
type De<K extends HistoryEvent["kind"]> = Extract<SimEvent, { kind: K }>;
const faits = <K extends HistoryEvent["kind"]>(kind: K) => longues.flatMap((s) => s.journal.filter((e): e is De<K> => e.kind === kind));

/** Trois États : `a` et `b` craignent `v`, voisin des deux, trois fois plus fort et brouillé avec eux. */
function troisEtats() {
  const sim = runSimulation({ ...mondes[0]!, diplomatie: "simple" }, { years: 50 });
  const { state, monde } = sim;
  const tp = travailPolitique(state, monde);
  state.diplomatie = diplomatieInitiale();
  const [a, b, v] = state.states.map((s, e) => ({ s, e })).filter(({ s, e }) => s.founded && s.mort === null && tp.capitale[e]! >= 0).map(({ e }) => e) as [number, number, number];
  const S = state.states.length;
  tp.guerre.fill(0);
  state.guerres.suzerain.fill(-1);
  state.guerres.rancunes = state.guerres.rancunes.map(() => []);
  for (const l of state.politique.relation) l.fill(0);
  for (const e of [a, b]) {
    tp.voisin[e * S + v] = tp.voisin[v * S + e] = 1;
    state.politique.relation[e]![v] = state.politique.relation[v]![e] = -0.6;
    tp.pop[e] = 10_000;
    state.guerres.rancunes[e]!.push({ contre: v, ville: -1, poids: 1, source: `war_end:1:${e}` });
  }
  tp.pop[v] = 30_000;
  for (const e of [a, b, v]) [state.economie.tresor[e], state.states[e]!.stabilite] = [1, 0.7];
  const vus: { event: HistoryEvent; cause?: Cause }[] = [];
  const passer = (annees: number) => {
    for (let k = 0; k < annees; k++) stepDiplomatie(state, ++state.year, 12_345 + state.year, tp, (event, cause) => vus.push({ event, ...(cause ? { cause } : {}) }));
  };
  return { state, tp, a, b, v, S, vus, passer };
}

describe("le pacte de défense (V4-279)", () => {
  it("deux États menacés par un troisième signent, et le pacte tombe quand la menace disparaît", () => {
    const m = troisEtats();
    m.passer(40);
    const id = (e: number) => m.state.states[e]!.id;
    expect(m.vus).toHaveLength(1);
    expect(m.vus[0]!.event).toMatchObject({ kind: "pact_signed", againstId: id(m.v), joinedId: null });
    expect(sources(m.vus[0]!.cause).sort()).toEqual([`war_end:1:${m.a}`, `war_end:1:${m.b}`].sort());
    expect(m.state.diplomatie!.pactes[0]!.membres.sort()).toEqual([m.a, m.b].sort());

    m.tp.pop[m.v] = 5_000;
    m.passer(5);
    expect(m.vus[1]!.event).toMatchObject({ kind: "pact_broken", reason: "threat_gone", ended: true });
    expect(m.state.diplomatie!.pactes).toEqual([]);
  });

  it("sans menace commune, personne ne signe", () => {
    const m = troisEtats();
    m.state.politique.relation[m.b]![m.v] = 0.5;
    m.state.guerres.rancunes[m.b] = [];
    m.passer(40);
    expect(m.vus).toEqual([]);
  });

  it("l'ennemi tombé, ou un signataire soumis, y met fin et se dit", () => {
    const m = troisEtats();
    m.passer(40);
    m.state.guerres.suzerain[m.a] = m.v;
    m.passer(1);
    expect(m.vus.at(-1)!.event).toMatchObject({ kind: "pact_broken", reason: "submitted", ended: true });

    const n = troisEtats();
    n.passer(40);
    [n.state.states[n.v]!.founded, n.state.states[n.v]!.mort] = [false, n.state.year];
    n.passer(1);
    expect(n.vus.at(-1)!.event).toMatchObject({ kind: "pact_broken", reason: "enemy_gone" });
    expect(sources(n.vus.at(-1)!.cause)).toContain(eventId("state_fall", n.state.year - 1, n.state.states[n.v]!.id));
  });
});

// Des siècles entiers sur un grand monde, parfois rejoués : quelques secondes chacun, plus sur une machine chargée.
describe("les pactes dans l'histoire", { timeout: 30_000 }, () => {
  it("au réglage simple, rien ne naît", () => {
    const sim = runSimulation({ ...base, diplomatie: "simple" }, { years: 200 });
    expect(sim.state.diplomatie).toBeUndefined();
    expect(sim.journal.some((e) => e.kind === "pact_signed")).toBe(false);
  });

  it("il s'en signe, chacun entre des États distincts, et chaque fin cite sa signature", () => {
    const signes = faits("pact_signed");
    expect(signes.length).toBeGreaterThan(3);
    for (const e of signes) {
      expect(new Set([...e.stateIds, e.againstId]).size).toBe(e.stateIds.length + 1);
      if (e.joinedId) expect(e.stateIds).toContain(e.joinedId);
    }
    const connus = new Set(signes.map(idOf));
    const fins = faits("pact_broken");
    expect(fins.length).toBeGreaterThan(0);
    for (const e of fins) expect(connus.has(sources(e.cause)[0] ?? ""), idOf(e)).toBe(true);
  });

  it("un signataire défend l'autre, et n'attaque jamais à ses côtés pour autant", () => {
    let venus = 0;
    for (const s of longues) {
      const pactes = s.journal.filter((e): e is De<"pact_signed"> => e.kind === "pact_signed");
      for (const w of s.journal) {
        if (w.kind !== "war" || w.imposed) continue;
        const [chef, ...allies] = w.defenders;
        venus += allies.filter((x) => pactes.some((p) => p.year <= w.year && p.stateIds.includes(chef!) && p.stateIds.includes(x))).length;
      }
    }
    expect(venus).toBeGreaterThan(0);
  });

  it("chaque absent laisse une rancune à qui l'a appelé", () => {
    const m = longues.find((s) => s.journal.some((e) => e.kind === "pact_broken" && e.reason === "absent"));
    // La rancune s'efface avec les ans : on la lit l'année même, dans une histoire arrêtée là.
    expect(m).toBeDefined();
    const e = m!.journal.find((x): x is De<"pact_broken"> => x.kind === "pact_broken" && x.reason === "absent")!;
    let vue = false;
    runSimulation(mondes[longues.indexOf(m!)]!, { years: 700, onYear: (state, year) => { if (year === e.year) vue = state.guerres.rancunes.some((l) => l.some((r) => r.source === idOf(e))); } });
    expect(vue).toBe(true);
  });

  it("le même monde donne la même histoire ; l'instantané garde les pactes, et le réglage se change en cours de partie", () => {
    const monde = mondes[1]!;
    const s = runSimulation(monde, { years: 300, instantane: true });
    expect(runSimulation(monde, { years: 300 }).journal).toEqual(s.journal);
    const garde = versInstantane(s.instantane!);
    const lire = () => depuisInstantane(garde);
    expect(lire().diplomatie?.pactes).toEqual(s.instantane!.diplomatie!.pactes);
    expect(avancerDesAnnees(lire(), { ...monde, diplomatie: "simple" }, 1).state.diplomatie).toBeUndefined();
    const dUnCoup = avancerDesAnnees(lire(), monde, 10);
    let etat = lire();
    for (let k = 0; k < 10; k++) etat = avancerDesAnnees(etat, monde, 1).state;
    expect(etat.diplomatie).toEqual(dUnCoup.state.diplomatie);
  });

  it("le présent les garde, et la frise et la page d'un État les disent en français", () => {
    for (const [k, s] of longues.entries()) {
      const present = zHistoryPresent.parse(JSON.parse(JSON.stringify(presentDeLaSimulation(s, mondes[k]!))));
      expect(present.pacts ?? []).toEqual(pactesDuPresent(s.state));
    }
    const chronique = simulateHistory(mondes[0]!, { years: 700 });
    // Le journal entier : le tamis de la chronique ne garde que les plus marquants.
    const frise = chronicleToTimelineEntries({ ...chronique, events: longues[0]!.journal }, mondes[0]!).filter((e) => e.id.startsWith("history:pact_"));
    expect(frise.length).toBeGreaterThan(0);
    for (const e of frise) expect(`${e.title} ${e.summary}`).not.toMatch(/undefined|null|_/);
    const [un, deux, contre] = mondes[0]!.states;
    const resume = { ...chronique.summary!, present: { ...chronique.summary!.present!, pacts: [["defence", [un!.id, deux!.id], contre!.id, 210]] as [["defence", string[], string, number]] } };
    expect(histoireDe({ kind: "etat", stateId: contre!.id }, resume, [], mondes[0]!).some((l) => /^Pacte de défense entre .+, contre .+ \(depuis 210\)\.$/.test(l.text))).toBe(true);
  });
});
