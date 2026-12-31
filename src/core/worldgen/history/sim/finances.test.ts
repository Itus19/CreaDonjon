import { describe, expect, it } from "vitest";
import { LEVIES } from "../../armes";
import { POSTES } from "../../depense";
import { CLES_DE_TRACES } from "../../reponses";
import { deriveSeed } from "../../seed";
import type { AbstractWorld } from "../../world";
import { grandMonde } from "../grandMondeEssai";
import { MONDE_ESSAI } from "../mondeEssai";
import { simulateHistory, type HistoryEvent } from "../simulate";
import { chronicleToTimelineEntries } from "../timeline";
import { budgetDe, facteurDeLaLevee, garnison, impotRessenti, paieLePoste, partDesRefugies, type BudgetSim } from "./coffres";
import { travailContestations } from "./contestations";
import type { WorldSimState } from "./etat";
import { compterLesRefugies, depenser, tientUnPassage } from "./finances";
import { depuisInstantane, versInstantane } from "./instantane";
import type { SimEvent } from "./journal";
import { indexerMonde } from "./monde";
import { avancerDesAnnees, runSimulation } from "./pas";
import { travailPolitique } from "./politique";

const base = { ...grandMonde(), politique: "alive" as const };
const vivant = { ...base, finances: "alive" as const };
const NOUVEAUX = ["mutiny", "usage_lost"];
const graine = (k: number): AbstractWorld => ({ ...vivant, seed: deriveSeed(base.seed, "finances", k) });
const tresors: number[] = [];
const sims = Array.from({ length: 3 }, (_, k) =>
  runSimulation(graine(k), { years: 600, onYear: (s) => s.states.forEach((x, e) => { if (x.founded && x.mort === null) tresors.push(s.economie.tresor[e]!); }) }),
);

describe("les finances dans l'histoire (V4-341)", () => {
  it("au réglage simple, l'histoire et son résumé sont ceux d'avant, à l'octet", () => {
    const absente = simulateHistory(base, { years: 100 });
    expect(JSON.stringify(simulateHistory({ ...base, finances: "simple" }, { years: 100 }))).toBe(JSON.stringify(absente));
    expect(absente.events.some((e) => NOUVEAUX.includes(e.kind))).toBe(false);
  });

  it("à graine égale, la même histoire", () => {
    expect(runSimulation(graine(1), { years: 600 }).journal).toEqual(sims[1]!.journal);
  });

  it("dix ans d'un coup valent dix fois un an, et l'état se relit tel quel", () => {
    const depart = runSimulation(graine(0), { years: 150 }).state;
    const relu = () => depuisInstantane(JSON.parse(JSON.stringify(versInstantane(depart))) as never);
    expect(relu().finances).toEqual(depart.finances);
    const dUnCoup = avancerDesAnnees(relu(), graine(0), 10);
    let pas = relu();
    for (let k = 0; k < 10; k++) pas = avancerDesAnnees(pas, graine(0), 1).state;
    expect(pas).toEqual(dUnCoup.state);
  });

  it("le trésor reste un nombre dans ses bornes, et sert : il s'entasse moins qu'au réglage simple", () => {
    const simples: number[] = [];
    for (let k = 0; k < 3; k++) runSimulation({ ...graine(k), finances: "simple" }, { years: 600, onYear: (s) => s.states.forEach((x, e) => { if (x.founded && x.mort === null) simples.push(s.economie.tresor[e]!); }) });
    // Un édit rentable peut passer un peu le plafond de l'année.
    expect(tresors.every((t) => t >= -2 && t <= 12)).toBe(true);
    const auPlafond = (l: number[]) => l.filter((t) => t >= 10).length / l.length;
    expect(auPlafond(tresors)).toBeLessThan(auPlafond(simples));
  });

  it("chaque fait nouveau se raconte à la frise, sans trou", () => {
    const chronique = simulateHistory(vivant, { years: 100 });
    const stateId = vivant.states[0]!.id;
    const siteId = vivant.sites[0]!.id;
    const faits = [
      { kind: "mutiny", year: 10, stateId, siteId },
      { kind: "usage_lost", year: 11, stateId, trace: "public_granaries", siteCount: 1 },
      { kind: "usage_lost", year: 12, stateId, trace: "quarantine", siteCount: 3 },
    ] as HistoryEvent[];
    const lignes = chronicleToTimelineEntries({ ...chronique, events: faits }, vivant).filter((l) => /mutiny|usage_lost/.test(l.id));
    expect(lignes).toHaveLength(3);
    for (const l of lignes) expect(`${l.title} ${l.summary}`).not.toMatch(/undefined|null|NaN/);
  });

  it("une histoire qui commence avant l'an zéro se déroule, l'ombre vivante aussi", () => {
    expect(() => runSimulation({ ...graine(2), ombre: "alive", presentYear: 50 }, { years: 250 })).not.toThrow();
  });
});

/** Un État debout d'une histoire faite, prêt à tenir une année de comptes. */
const debout = (x: Partial<BudgetSim>, tresor: number) => {
  const state: WorldSimState = structuredClone(sims[0]!.state);
  const monde = indexerMonde(graine(0));
  const tp = travailPolitique(state, monde);
  const e = state.states.findIndex((s, k) => s.founded && s.mort === null && budgetDe(state, k) !== null && (tp.capitale[k] ?? -1) >= 0);
  Object.assign(state.finances!.budgets[e]!, { ordre: [], payes: 0, coupes: 0, sans: POSTES.map(() => -1), sansSolde: 0, remise: null, percepteur: 0, ...x });
  state.economie.tresor[e] = tresor;
  const emis: SimEvent[] = [];
  // Jamais une année de budget : on garde celui qu'on vient d'écrire.
  let annee = state.year + 1;
  const an = (crises = 0) => {
    while ((annee - state.startYear + e) % 10 === 0) annee += 1;
    state.economie.tresor[e] = depenser(state, annee++, monde, tp, e, { guerre: true, crises, epidemie: false }, (ev, cause) => emis.push({ ...ev, ...(cause ? { cause } : {}) } as SimEvent));
  };
  return { state, monde, e, emis, an, budget: state.finances!.budgets[e]! };
};

describe("une année de comptes", () => {
  it("une armée payée se mutine après deux ans sans solde, une fois ; la levée de tous, jamais", () => {
    const paye = debout({ levee: LEVIES.indexOf("paid") }, -1.5);
    const avant = paye.state.states[paye.e]!.stabilite;
    paye.an(5);
    expect(paye.emis).toHaveLength(0);
    paye.an(5);
    paye.an(5);
    expect(paye.emis.map((x) => x.kind)).toEqual(["mutiny"]);
    expect(paye.state.states[paye.e]!.stabilite).toBeCloseTo(Math.max(0, avant - 0.1));
    const tous = debout({ levee: LEVIES.indexOf("all_free") }, -1.5);
    for (let k = 0; k < 4; k++) tous.an(5);
    expect(tous.emis).toHaveLength(0);
  });

  it("des coffres vides coupent le dernier poste, et qui le voulait le ressent ; un poste jamais payé ne manque à personne", () => {
    const greniers = POSTES.indexOf("granaries");
    const d = debout({ ordre: [POSTES.indexOf("guard"), greniers], sans: POSTES.map((p) => (p === "granaries" ? 0 : -1)) }, -1);
    d.an(3);
    expect(paieLePoste(d.state, d.e, "granaries")).toBe(false);
    expect([...impotRessenti(d.budget, 0).coupe]).toEqual(["granaries"]);
  });

  it("dix ans sans le poste, l'usage qu'il payait s'éteint, faute d'argent", () => {
    const greniers = POSTES.indexOf("granaries");
    const d = debout({ ordre: [greniers], sans: POSTES.map((p) => (p === "granaries" ? 30 : -1)) }, -2);
    const r = CLES_DE_TRACES.indexOf("public_granaries");
    const tp = travailPolitique(d.state, d.monde);
    const i = tp.capitale[d.e]!;
    d.state.reponses!.traces[i] = [[r, 1, d.state.year - 50, 0, 0]];
    // L'année du budget, l'État relit ce qu'il veut : sa capitale tient encore ses greniers, il les veut toujours.
    let an = d.state.year + 1;
    while ((an - d.state.startYear + d.e) % 10 !== 0) an += 1;
    depenser(d.state, an, d.monde, tp, d.e, { guerre: true, crises: 5, epidemie: false }, (ev, cause) => d.emis.push({ ...ev, ...(cause ? { cause } : {}) } as SimEvent));
    expect(d.emis.find((x) => x.kind === "usage_lost")).toMatchObject({ trace: "public_granaries", cause: { kind: "faute_d_argent" } });
    expect(d.state.reponses!.traces[i]).toEqual([]);
  });
});

describe("les suites de la guerre (§7.6)", () => {
  it("une ville prise est tenue trente ans ; celle qui a rompu ne l'est pas", () => {
    const state = structuredClone(sims[0]!.state);
    const [a, b] = [0, 1];
    state.states[b]!.naissance = -9999;
    state.politique.maitres[0] = [[state.year - 100, a], [state.year - 10, b]] as never;
    expect(garnison(state, 0)).toBe(true);
    state.politique.maitres[0] = [[state.year - 100, a], [state.year - 30, b]] as never;
    expect(garnison(state, 0)).toBe(false);
    state.states[b]!.naissance = state.year - 10;
    state.politique.maitres[0] = [[state.year - 100, a], [state.year - 10, b]] as never;
    expect(garnison(state, 0)).toBe(false);
    delete state.finances;
    expect(garnison(state, 0)).toBe(false);
    expect(facteurDeLaLevee(state, 0, 100)).toBe(1);
  });

  it("les gens chassés comptent dix ans là où ils arrivent", () => {
    const state = structuredClone(sims[0]!.state);
    const monde = indexerMonde(graine(0));
    const i = state.sites.findIndex((s) => s.founded);
    state.finances!.refugies = [];
    const tc = travailContestations(graine(0), monde);
    const exode = { kind: "exodus", year: state.year, people: Math.ceil(state.population.pop[i]! * 0.1), toSiteIds: [monde.siteIds[i]!] } as unknown as SimEvent;
    compterLesRefugies(state, state.year, tc, [exode], 0);
    expect(partDesRefugies(state, i)).toBeCloseTo(0.1, 1);
    compterLesRefugies(state, state.year + 10, tc, [], 0);
    expect(partDesRefugies(state, i)).toBe(0);
  });

  it("un passage se lit sur la carte, et tous les lieux n'en sont pas un", () => {
    const monde = indexerMonde(MONDE_ESSAI);
    const state = runSimulation(MONDE_ESSAI, { years: 20 }).state;
    expect(monde.siteIds.every((_, i) => tientUnPassage(state, monde, i))).toBe(false);
  });
});
