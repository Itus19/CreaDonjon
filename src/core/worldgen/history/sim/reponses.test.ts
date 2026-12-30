import { NOUVEAUX_SAVOIRS } from "../../savoirs";
import { describe, expect, it } from "vitest";
import { NB_AXES } from "../../moeurs";
import { CLES_DE_TRACES, CRISES, REPONSES, VALEURS_DES_TRACES, type CleDeTrace, type Crise } from "../../reponses";
import { NOUVELLES_VALEURS } from "../../valeurs";
import { deriveSeed } from "../../seed";
import { grandMonde } from "../grandMondeEssai";
import { MONDE_ESSAI } from "../mondeEssai";
import { COUCHES } from "./couches";
import type { WorldSimState } from "./etat";
import { indexerMonde } from "./monde";
import { depuisInstantane, versInstantane } from "./instantane";
import { idOf, type SimEvent } from "./journal";
import { avancerDesAnnees, avancerDUnAn, runSimulation, type Simulation } from "./pas";
import { choisirReponse, effetDe, facteursDesTraces, GENERATION, poser, reponsesInitiales, stepReponses, tracesDeLaVille, travailReponses, type Societe } from "./reponses";

const rang = (k: CleDeTrace) => CLES_DE_TRACES.indexOf(k);
const societe = (moeurs: number[], plus: Partial<Societe> = {}): Societe => ({ moeurs, richesse: 0, stabilite: 0, traces: [], vecu: 0, ...plus });

/** Joue la seule couche des réponses sur une copie de l'état, avec ce journal pour l'année. */
function vivre(sim: Simulation, evenements: (year: number) => SimEvent[], annees = 1, avant: (s: WorldSimState) => void = () => {}, seed = 1): { state: WorldSimState; ecrits: SimEvent[] } {
  const state = structuredClone(sim.state);
  avant(state);
  const t = travailReponses(sim.monde);
  const ecrits: SimEvent[] = [];
  for (let y = state.year; y < sim.state.year + annees; y++) stepReponses(state, y, seed * 100_003 + y, sim.monde, t, evenements(y), (e, cause) => ecrits.push({ ...e, ...(cause ? { cause } : {}) } as SimEvent));
  return { state, ecrits };
}

const vider = (s: WorldSimState) => { s.reponses = facteursDesTraces({ ...s.reponses!, traces: s.reponses!.traces.map(() => []) }); };
const epidemie = (year: number, siteIds: string[]) => ({ kind: "epidemic", year, endYear: year, name: "la fièvre", siteIds, siteCount: siteIds.length, originSiteId: siteIds[0], deathShare: 0.2, tradeRoute: false }) as unknown as SimEvent;

describe("la couche des réponses aux crises (V4-36)", () => {
  const petits = Array.from({ length: 20 }, (_, k) => runSimulation({ ...MONDE_ESSAI, seed: deriveSeed(MONDE_ESSAI.seed, "reponses", k) }, { years: 1_000 }));

  it("chaque genre de crise ouvre au moins quatre réponses, toutes tirées sur vingt graines", () => {
    for (const crise of CRISES) {
      const vues = new Set<CleDeTrace>();
      // Des sociétés de toutes sortes : vingt graines de mœurs, de la magie absente à la magie partout (V4-42), cent tirages chacune.
      for (let g = 0; g < 20; g++) {
        const moeurs = Array.from({ length: NB_AXES }, (_, a) => (deriveSeed(g, "moeurs", a) % 1_000) / 500 - 1);
        for (let u = 0; u < 100; u++) {
          // Tout admis : les savoirs de V4-343 ne naissent qu'au réglage `savoirs` vivant, là où ils sont tenus.
          const r = choisirReponse(crise, societe(moeurs, { magie: g / 19 }), (u + 0.5) / 100, () => true);
          if (r) vues.add(r);
          expect(NOUVEAUX_SAVOIRS as readonly string[]).not.toContain(choisirReponse(crise, societe(moeurs, { magie: g / 19 }), (u + 0.5) / 100));
        }
      }
      expect([...vues].sort(), crise).toEqual(REPONSES[crise].map((r) => r.trace).sort());
    }
  });

  it("dans de vraies histoires, chaque réponse cite la crise dont elle naît, qui existe au journal", () => {
    let reponses = 0;
    for (const sim of petits) {
      const ids = new Set(sim.journal.map(idOf));
      for (const e of sim.journal) {
        if (e.kind !== "response") continue;
        reponses++;
        expect(e.cause?.kind).toBe("crise");
        expect(e.cause && "because" in e.cause && e.cause.because?.every((id) => ids.has(id))).toBe(true);
        expect(REPONSES[e.crisis].some((r) => r.trace === e.trace)).toBe(true);
      }
    }
    expect(reponses).toBeGreaterThan(100);
  });

  it("deux villes de mœurs opposées répondent différemment à la même crise, en moyenne", () => {
    const part = (crise: Crise, moeurs: number[], k: CleDeTrace) => {
      let n = 0;
      for (let u = 0; u < 1_000; u++) if (choisirReponse(crise, societe(moeurs), (u + 0.5) / 1_000) === k) n++;
      return n / 1_000;
    };
    const pieuse = [-0.8, -0.8, -0.8, 0.8, 0, 0];
    const libre = [0.8, 0.8, 0.8, -0.8, 0, 0];
    expect(part("epidemic", pieuse, "penance_cult")).toBeGreaterThan(3 * part("epidemic", libre, "penance_cult"));
    expect(part("epidemic", libre, "medicine")).toBeGreaterThan(2 * part("epidemic", pieuse, "medicine"));
    for (const crise of CRISES) {
      const ecart = REPONSES[crise].reduce((s, r) => s + Math.abs(part(crise, pieuse, r.trace) - part(crise, libre, r.trace)), 0) / 2;
      expect(ecart, crise).toBeGreaterThan(0.2);
    }
  });

  it("dans la simulation aussi : une ville pieuse et une ville libre ne gardent pas la même chose d'une épidémie", () => {
    const sim = runSimulation(grandMonde(), { years: 10 });
    const ids = sim.monde.siteIds.filter((_, i) => sim.state.sites[i].founded).slice(0, 200);
    const compter = (signe: number) => {
      const { ecrits } = vivre(sim, (y) => [epidemie(y, ids)], 1, (s) => {
        vider(s);
        s.reponses!.derniere.fill(-1);
        for (let i = 0; i < s.sites.length; i++) for (let a = 0; a < NB_AXES; a++) s.moeurs!.villes[i * NB_AXES + a] = a === 3 ? 0.8 * signe : a < 2 ? -0.8 * signe : 0;
      });
      return Object.fromEntries(ecrits.map((e) => (e.kind === "response" ? [e.trace, e.siteCount] : []))) as Partial<Record<CleDeTrace, number>>;
    };
    const [pieuses, libres] = [compter(1), compter(-1)];
    expect(pieuses.penance_cult ?? 0).toBeGreaterThan(2 * (libres.penance_cult ?? 0));
    expect(libres.medicine ?? 0).toBeGreaterThan(pieuses.medicine ?? 0);
  });

  it("une trace acquise change l'issue des crises suivantes : la quarantaine coupe court aux épidémies et sauve des gens, les greniers aussi", () => {
    const monde = grandMonde();
    const bilan = (trace: CleDeTrace | null) => {
      let malades = 0;
      let epidemies = 0;
      let gens = 0;
      for (let k = 0; k < 10; k++) {
        const world = { ...monde, seed: deriveSeed(monde.seed, "issue", k) };
        const depart = structuredClone(runSimulation(world, { years: 60 }).state);
        vider(depart);
        // Personne n'apprend rien pendant les trente ans mesurés : seule la trace posée compte.
        depart.reponses!.derniere.fill(depart.year);
        depart.sites.forEach((x, i) => { if (x.founded && trace) poser(depart, i, rang(trace), 1, depart.year, 0, 0); });
        const { state, events } = avancerDesAnnees(depart, world, 30);
        for (const e of events) {
          if (e.kind !== "epidemic") continue;
          malades += e.siteCount;
          epidemies++;
        }
        gens += state.population.pop.reduce((x, y) => x + y, 0);
      }
      return { etendue: malades / epidemies, gens };
    };
    const rien = bilan(null);
    // Moins de villes par épidémie. Leur nombre, lui, monte : des villes épargnées ne sont pas immunisées.
    const quarantaine = bilan("quarantine");
    expect(quarantaine.etendue).toBeLessThan(0.7 * rien.etendue);
    expect(quarantaine.gens).toBeGreaterThan(rien.gens);
    expect(bilan("public_granaries").gens).toBeGreaterThan(rien.gens);
  }, 30_000);

  it("les facteurs suivent les traces, au prorata de leur force", () => {
    const s = structuredClone(runSimulation(MONDE_ESSAI, { years: 10 }).state);
    s.reponses = reponsesInitiales(indexerMonde(MONDE_ESSAI));
    expect(effetDe(s, 0, "secheresse")).toBe(1);
    poser(s, 0, rang("irrigation"), 0.5, 1, 0, 0);
    expect(effetDe(s, 0, "secheresse")).toBeCloseTo(0.75, 9);
    poser(s, 0, rang("irrigation"), 1, 2, 0, 0);
    expect(effetDe(s, 0, "secheresse")).toBeCloseTo(0.5, 9);
  });

  it("deux traces contraires ne vivent pas ensemble, et une ville en garde huit au plus", () => {
    const s = structuredClone(runSimulation(MONDE_ESSAI, { years: 10 }).state);
    vider(s);
    poser(s, 0, rang("charter"), 1, 1, 0, 0);
    poser(s, 0, rang("strong_rule"), 1, 2, 0, 0);
    expect(tracesDeLaVille(s, 0).map((t) => t.key)).toEqual(["strong_rule"]);
    for (let k = 0; k < CLES_DE_TRACES.length; k++) poser(s, 0, k, 1, 3, 0, 0);
    expect(tracesDeLaVille(s, 0).length).toBeLessThanOrEqual(8);
  });

  it("une ville ne répond qu'une fois par génération au même genre de crise", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 10 });
    const ids = sim.monde.siteIds.filter((_, i) => sim.state.sites[i].founded);
    const { state } = vivre(sim, (y) => [epidemie(y, ids)], GENERATION, (s) => { s.reponses!.vecu.fill(0); s.reponses!.derniere.fill(-1); });
    ids.forEach((id) => expect(state.reponses!.vecu[sim.monde.siteIds.indexOf(id) * CRISES.length]).toBe(1));
  });

  it("les traces voyagent : posée dans une ville sur dix, une coutume a gagné plus de villes encore en quatre-vingts ans", () => {
    const sim = runSimulation(grandMonde(), { years: 10 });
    let villes = 0;
    const { state } = vivre(sim, () => [], 80, (s) => {
      vider(s);
      for (let i = 0; i < s.sites.length; i += 10) if (s.sites[i].founded) { poser(s, i, rang("medicine"), 1, 1, 0, 0); villes++; }
    });
    const ici = state.sites.map((_, i) => tracesDeLaVille(state, i));
    expect(ici.filter((t) => t.some((x) => x.key === "medicine" && x.borrowed)).length).toBeGreaterThan(villes);
  });

  it("V4-270 — une trace pousse les valeurs nouvelles : un tribunal de la foi tire la pureté, une charte la loi écrite", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 10 });
    const valeur = (s: WorldSimState, cle: string) => s.moeurs!.valeurs![NOUVELLES_VALEURS.indexOf(cle as never)]!;
    const avec = (k: CleDeTrace) => vivre(sim, () => [], 20, (s) => { vider(s); s.moeurs!.valeurs!.fill(0); poser(s, 0, rang(k), 1, 1, 0, 0); }).state;
    expect(valeur(avec("inquisition"), "purity")).toBeGreaterThan(0);
    expect(valeur(avec("charter"), "law")).toBeGreaterThan(0);
    expect(valeur(avec("chaste_orders"), "modesty")).toBeLessThan(0);
    expect(Object.keys(VALEURS_DES_TRACES).every((k) => CLES_DE_TRACES.includes(k as CleDeTrace))).toBe(true);
  });

  it("sans crise, une trace s'use et finit par s'oublier", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 10 });
    const seule = (s: WorldSimState) => { vider(s); poser(s, 0, rang("diaspora"), 1, 1, 0, 0); };
    expect(tracesDeLaVille(vivre(sim, () => [], 50, seule).state, 0)).toHaveLength(1);
    expect(tracesDeLaVille(vivre(sim, () => [], 200, seule).state, 0)).toHaveLength(0);
  });

  it("la même graine donne les mêmes traces ; coupée, la couche ne laisse rien", () => {
    const a = runSimulation(MONDE_ESSAI, { years: 300 });
    expect(runSimulation(MONDE_ESSAI, { years: 300 }).state.reponses).toEqual(a.state.reponses);
    const sans = runSimulation(MONDE_ESSAI, { years: 300, couches: COUCHES.filter((c) => c !== "reponses") });
    expect(sans.state.reponses).toBeUndefined();
    expect(sans.journal.some((e) => e.kind === "response")).toBe(false);
  });

  it("l'instantané garde les traces, relit leurs facteurs, et un instantané plus ancien repart sans trace", () => {
    const { state } = runSimulation(MONDE_ESSAI, { years: 300 });
    const relu = depuisInstantane(JSON.parse(JSON.stringify(versInstantane(state))));
    state.sites.forEach((_, i) => {
      expect(tracesDeLaVille(relu, i).map((t) => t.key).sort()).toEqual(tracesDeLaVille(state, i).map((t) => t.key).sort());
      expect(effetDe(relu, i, "contagion")).toBeCloseTo(effetDe(state, i, "contagion"), 2);
    });
    const ancien = versInstantane(state);
    delete (ancien.etat as { reponses?: unknown }).reponses;
    const apres = depuisInstantane(ancien);
    expect(() => avancerDUnAn(apres, MONDE_ESSAI, apres.year)).not.toThrow();
  });
});
