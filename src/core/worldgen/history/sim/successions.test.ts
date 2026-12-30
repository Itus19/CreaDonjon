import { describe, expect, it } from "vitest";
import type { LoiDeSuccession } from "../../succession";
import { grandMonde } from "../grandMondeEssai";
import type { HistoryEvent } from "../simulate";
import { versInstantane, depuisInstantane } from "./instantane";
import { chaineDesCauses, idOf, indexDuJournal, type SimEvent } from "./journal";
import { travailGuerres } from "./guerres";
import { indexerMonde } from "./monde";
import { avancerDesAnnees, runSimulation } from "./pas";
import { travailPolitique } from "./politique";
import { succeder } from "./successions";
import { resumeDeLHistoire } from "./resume";
import { presentDe, presentPourLaVille } from "../present";
import { secretDuTrone } from "../../../rules/sceneLife";
import type { SceneState } from "../../../rules/scene";

type Succession = Extract<HistoryEvent, { kind: "succession" }>;
const successions = (j: readonly SimEvent[]) => j.filter((e): e is Extract<SimEvent, { kind: "succession" }> => e.kind === "succession");
const vivre = (seed: number, loiDeSuccession?: LoiDeSuccession, years = 600) => runSimulation({ ...grandMonde(), seed }, { years, ...(loiDeSuccession ? { loiDeSuccession } : {}) });

describe("les règles de succession dans l'histoire (V4-44)", () => {
  it("un royaume à partage se divise plus souvent qu'un royaume à aînesse (vingt graines)", () => {
    const divisions = (loi: LoiDeSuccession) => {
      let partages = 0;
      let nes = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const { journal } = vivre(seed, loi, 400);
        partages += successions(journal).filter((e) => e.outcome === "partition").length;
        nes += journal.filter((e) => e.kind === "state_birth" && e.fromStateId !== null).length;
      }
      return { partages, nes };
    };
    const partage = divisions("partition");
    const ainesse = divisions("primogeniture");
    expect(ainesse.partages).toBe(0);
    expect(partage.partages).toBeGreaterThan(10);
    expect(partage.nes).toBeGreaterThan(ainesse.nes);
  }, 60_000);

  const mondes = [1, 2, 3, 4, 5, 6].map((s) => vivre(s));

  it("une crise de succession a toujours une cause lisible : sa raison, et la fin de règne qui l'a ouverte", () => {
    let crises = 0;
    for (const { journal } of mondes) {
      const index = indexDuJournal(journal);
      for (const e of successions(journal)) {
        expect(e.cause).toBeDefined();
        const chaine = chaineDesCauses(index, idOf(e));
        expect(chaine.some((m) => m.kind === "ruler_death")).toBe(true);
        if (e.outcome !== "crisis") continue;
        crises += 1;
        expect(e.reason).not.toBeNull();
        expect(["sans_heritier", "heritiers_rivaux", "vote_conteste", "choix_conteste"]).toContain(e.cause!.kind);
      }
    }
    expect(crises).toBeGreaterThan(10);
  });

  it("régences, crises, partages et mariages arrivent tous", () => {
    const vues = new Set<Succession["outcome"]>();
    for (const { journal } of mondes) for (const e of successions(journal)) vues.add(e.outcome);
    for (const issue of ["crisis", "marriage", "partition", "regency"] as const) expect(vues).toContain(issue);
  });

  it("un trône vide revient à la maison qu'un mariage y a liée ; sans mariage, jamais", () => {
    const world = { ...grandMonde(), seed: 2 };
    const depart = runSimulation(world, { years: 100, instantane: true }).instantane!;
    const monde = indexerMonde(world);
    const essayer = (annee: number | null, graine: number) => {
      const state = structuredClone(depart);
      const politique = travailPolitique(state, monde);
      const journal: SimEvent[] = [];
      const emit = (event: HistoryEvent, cause?: SimEvent["cause"]) => journal.push({ ...event, importance: 1, ...(cause ? { cause } : {}) });
      const [e, b] = state.states.flatMap((s, k) => (s.founded ? [k] : []));
      state.states[e].passe = true;
      state.politique.relation[e][b] = state.politique.relation[b][e] = 0.5;
      state.guerres.suzerain.fill(-1);
      const trone = state.successions!.trones[e]!;
      trone.loi = 0;
      trone.trouble = null;
      trone.mariage = annee === null ? null : { etat: b, annee };
      const villes = state.politique.maitre.flatMap((m, i) => (m === e && state.sites[i].founded ? [i] : []));
      succeder(state, e, state.year, { graine, monde, politique, guerres: travailGuerres(world, state, monde), emit });
      return { state, journal, e, b, villes };
    };
    let unions = 0;
    for (let graine = 1; graine <= 80; graine++) {
      const { state, journal, e, b, villes } = essayer(depart.year - 20, graine);
      const union = successions(journal).find((x) => x.outcome === "union");
      if (!union) continue;
      unions += 1;
      expect(union.cause).toMatchObject({ kind: "mariage" });
      expect(state.states[e]).toMatchObject({ founded: false, causeDeMort: "union" });
      for (const i of villes) expect(state.politique.maitre[i]).toBe(b);
      expect(journal.find((x) => x.kind === "state_fall")?.cause).toMatchObject({ kind: "mariage" });
    }
    expect(unions).toBeGreaterThan(3);
    for (let graine = 1; graine <= 40; graine++) {
      for (const annee of [null, depart.year - 200]) expect(successions(essayer(annee, graine).journal).some((x) => x.outcome === "union")).toBe(false);
    }
  }, 20_000);

  it("les trônes continuent après le présent, et un monde d'avant ce ticket reçoit ses lois", () => {
    const world = { ...grandMonde(), seed: 3 };
    const sim = runSimulation(world, { years: 300, instantane: true });
    const relu = depuisInstantane(versInstantane(sim.instantane!));
    expect(relu.successions).toEqual(sim.instantane!.successions);
    expect(avancerDesAnnees(relu, world, 30)).toEqual(avancerDesAnnees(relu, world, 30));
    const ancien = { ...relu };
    delete ancien.successions;
    const apres = avancerDesAnnees(ancien, world, 1).state;
    apres.states.forEach((s, e) => {
      if (s.founded) expect(apres.successions!.trones[e]).not.toBeNull();
    });
  });

  it("le présent dit la loi de chaque trône et ce qui s'y passe, jusqu'à la page de la ville et au récit", () => {
    const world = grandMonde();
    const resume = resumeDeLHistoire(runSimulation(world, { years: 400 }), world, { globalAnomalyC: 0, centuryTrendC: 0 });
    const trones = resume.present!.thrones!;
    for (const s of world.states) expect(trones.some((t) => t[0] === s.id)).toBe(true);
    const site = world.sites.find((s) => s.stateId !== null)!;
    // Une crise posée sur son trône : la ville la porte, avec la source que la frise et les rumeurs citent.
    resume.present!.thrones = trones.map((t) => (t[0] === site.stateId ? [t[0], 2, 0, [1, 399, 2]] : t));
    const present = presentPourLaVille(presentDe(site.id, resume)!);
    expect(present.throne).toEqual({ law: "election", heirs: "all", trouble: { kind: "crisis", since: 399, reason: "disputed_vote", source: `succession:399:${site.stateId}:crisis` } });
    const scene = { locationId: "v", time: { day: 1, hour: 8 }, life: { locationId: "v", settlement: { history_present: present } } } as unknown as SceneState;
    expect(secretDuTrone(scene)[0]!.text).toMatch(/par élection.*disputé depuis l'an 399 : le vote est contesté/);
    expect(secretDuTrone({ ...scene, locationId: "foret" } as SceneState)).toEqual([]);
  });

  it("la carte est toujours tenue au présent : ses États vivent, sans royaume du passé", () => {
    for (const { state } of mondes) {
      expect(state.states.filter((s) => !s.passe && !s.founded)).toEqual([]);
      expect(state.states.filter((s) => s.passe && s.founded)).toEqual([]);
    }
  });
});
