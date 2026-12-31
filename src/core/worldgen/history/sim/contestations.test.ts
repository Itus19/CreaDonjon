import { describe, expect, it } from "vitest";
import { DEGRES, REVOLTE } from "../../contestation";
import { loiDeLaCle } from "../../lois";
import { zHistoryPresent, type HistorySummary } from "../../../schemas/blocks/historySummary";
import { regimeDepuisRangs, zRegimeGarde } from "../../regimeAxes";
import { CLES_DE_TRACES } from "../../reponses";
import { deriveSeed } from "../../seed";
import { grandMonde } from "../grandMondeEssai";
import { histoireDe } from "../histoire";
import { simulateHistory } from "../simulate";
import { chronicleToTimelineEntries } from "../timeline";
import { CONTESTATIONS_MAX, ecrireLePouvoir } from "./contestations";
import { appliquerLesFaits } from "./faits";
import { indexerMonde } from "./monde";
import { presentDeLaSimulation, resumeDeLHistoire } from "./resume";
import { depuisInstantane, versInstantane } from "./instantane";
import { idOf, type SimEvent } from "./journal";
import { avancerDesAnnees, runSimulation } from "./pas";

const route = grandMonde();
const base = { ...route, links: [...route.links, ...route.sites.slice(12).map((site, k) => ({ a: route.sites[k]!.id, b: site.id, distanceKm: 40, kind: "road" as const }))] };
const mondes = Array.from({ length: 4 }, (_, k) => ({ ...base, seed: deriveSeed(base.seed, "contestations", k), politique: "alive" as const }));
const longues = mondes.map((m) => runSimulation(m, { years: 700 }));
type Contest = Extract<SimEvent, { kind: "contest" }>;
const contestations = (j: readonly SimEvent[]) => j.filter((e): e is Contest => e.kind === "contest");

describe("les lois contestées dans l'histoire (V4-277)", () => {
  it("au réglage simple, rien ne naît : ni régime, ni contestation", () => {
    const sim = runSimulation({ ...base, politique: "simple" }, { years: 200 });
    expect(sim.state.regimes).toBeUndefined();
    expect(contestations(sim.journal)).toEqual([]);
  });

  it("chaque contestation nomme sa loi, son groupe et sa ville", () => {
    const toutes = longues.flatMap((s) => contestations(s.journal));
    expect(toutes.length).toBeGreaterThan(10);
    for (const c of toutes) {
      expect(loiDeLaCle(c.law), c.law).not.toBeNull();
      expect(c.group).toMatch(/^[a-z_]+:.+/);
      expect(c.since).toBeLessThanOrEqual(c.year);
      expect(DEGRES).toContain(c.degree);
    }
    expect(new Set(toutes.map((c) => c.outcome)).size).toBeGreaterThan(2);
  });

  it("chaque édit retiré ou adouci avant son heure cite sa contestation, écrite la même année", () => {
    let vus = 0;
    for (const { journal } of longues) {
      const ids = new Set(contestations(journal).map(idOf));
      for (const e of journal) {
        if (e.kind !== "edict" || e.cause?.kind !== "contestation") continue;
        vus += 1;
        expect(e.cause.because).toHaveLength(1);
        expect(ids.has(e.cause.because[0]!)).toBe(true);
      }
      for (const c of contestations(journal)) {
        if (!c.law.startsWith("edict:") || (c.outcome !== "withdrawn" && c.outcome !== "conceded")) continue;
        expect(journal.some((e) => e.kind === "edict" && e.outcome === "lifted" && e.year === c.year && e.cause?.kind === "contestation" && e.cause.because[0] === idOf(c))).toBe(true);
      }
    }
    expect(vus).toBeGreaterThan(0);
  });

  it("chaque régime déplacé nomme un fait du journal de la même année, et chaque loi obtenue, sa demande", () => {
    const change = longues.flatMap(({ journal }) => {
      const ids = new Map(journal.map((e) => [idOf(e), e]));
      for (const e of journal) {
        if (e.kind === "edict" && e.cause?.kind === "demande") expect(["law_demand", "contest"]).toContain(ids.get(e.cause.because[0]!)?.kind);
        if (e.kind !== "regime_change") continue;
        expect(e.from).not.toBe(e.to);
        const because = e.cause?.kind === "regime" ? e.cause.because : [];
        expect(because, idOf(e)).toHaveLength(1);
        expect(ids.get(because[0]!)?.year, idOf(e)).toBe(e.year);
      }
      return journal.filter((e) => e.kind === "regime_change");
    });
    expect(change.length).toBeGreaterThan(5);
  });

  it("chaque contestation se lit dans la frise, en français et sans clé technique", () => {
    const chronique = simulateHistory(mondes[0]!, { years: 700 });
    const genres = ["contest", "law_demand", "regime_change"];
    const n = chronique.events.filter((e) => genres.includes(e.kind)).length;
    const frise = chronicleToTimelineEntries(chronique, mondes[0]!).filter((e) => genres.some((g) => e.id.startsWith(`history:${g}`)));
    expect(n).toBeGreaterThan(0);
    expect(frise).toHaveLength(n);
    for (const e of frise) expect(`${e.title} ${JSON.stringify(e.summary)}`).not.toMatch(/undefined|null|edict:|trace:|_/);
  }, 20_000);

  it("deux contestations n'ont jamais le même identifiant, et l'état reste borné", () => {
    for (const { state, journal } of longues) {
      const ids = contestations(journal).map(idOf);
      expect(new Set(ids).size).toBe(ids.length);
      const r = state.regimes!;
      state.states.forEach((s, e) => {
        if (s.founded && r.axes[e]) expect(zRegimeGarde.safeParse(r.axes[e]).success).toBe(true);
        expect(r.contestations[e]!.length).toBeLessThanOrEqual(CONTESTATIONS_MAX);
        for (const c of r.contestations[e]!) expect(c[3]).toBeLessThanOrEqual(REVOLTE);
      });
    }
  });

  it("le même monde donne la même histoire, et dix pas d'un an, dix ans d'un coup", () => {
    const { state } = longues[0]!;
    const dun = avancerDesAnnees(state, mondes[0]!, 10);
    let x = state;
    const evenements: SimEvent[] = [];
    for (let k = 0; k < 10; k++) {
      const pas = avancerDesAnnees(x, mondes[0]!, 1);
      x = pas.state;
      evenements.push(...pas.events);
    }
    expect(evenements).toEqual(dun.events);
    expect(x.regimes).toEqual(dun.state.regimes);
  }, 20_000);

  it("l'instantané garde les régimes ; un monde d'avant les reçoit quand on allume le réglage, et les perd quand on l'éteint", () => {
    const { state } = longues[0]!;
    const relu = depuisInstantane(versInstantane(state));
    expect(relu.regimes!.contestations).toEqual(state.regimes!.contestations);
    const { regimes: _sans, ...avant } = state;
    expect(avancerDesAnnees(avant, mondes[0]!, 1).state.regimes!.axes.some((a) => a !== null)).toBe(true);
    expect(avancerDesAnnees(state, { ...mondes[0]!, politique: "simple" }, 1).state.regimes).toBeUndefined();
  }, 20_000);

  it("le présent garde le régime de chaque État vivant et ce qu'on y conteste, et la page de l'État le dit", () => {
    const m = mondes.find((_, k) => longues[k]!.state.regimes!.contestations.some((l) => l.some((c) => c[3] >= 0))) ?? mondes[0]!;
    const sim = longues[mondes.indexOf(m)]!;
    const resume = resumeDeLHistoire(sim, m, { globalAnomalyC: 0, centuryTrendC: 0 } as HistorySummary["climate"]);
    expect(zHistoryPresent.safeParse(resume.present).success).toBe(true);
    const vivants = sim.state.states.filter((s) => s.founded && s.mort === null);
    expect(resume.present!.regimes!.map((r) => r[0]).sort()).toEqual(vivants.map((s) => s.id).sort());
    const [etat] = resume.present!.regimes![0]!;
    const lignes = histoireDe({ kind: "etat", stateId: etat }, resume, [], m);
    expect(lignes.some((l) => /fait la loi|votent la loi|tient lieu de loi|vient des dieux/.test(l.text))).toBe(true);
    const simple = runSimulation({ ...base, politique: "simple" }, { years: 50 });
    expect(presentDeLaSimulation(simple, base).regimes).toBeUndefined();
  });

  it("ce qu'une personne pousse ou brise change le degré, et le pouvoir écrit par le MJ l'emporte", () => {
    const k = longues.findIndex((s) => s.state.regimes!.contestations.some((l) => l.some((c) => c[3] >= 0)));
    const m = mondes[Math.max(0, k)]!;
    const etat = () => depuisInstantane(versInstantane(longues[Math.max(0, k)]!.state));
    const monde = indexerMonde(m);
    const fait = (genre: "contest_helped" | "contest_broken", force: number, ville: string, annee: number) => ({ id: `${genre}:${annee}:${ville}`, genre, annee, saison: 1, ville, force, source: "personnage" as const });
    const essai = (genre: "contest_helped" | "contest_broken", force: number, degre: number) => {
      const s = etat();
      const e = s.states.findIndex((x, q) => x.founded && x.mort === null && s.regimes!.axes[q] && s.politique.maitre.includes(q));
      const i = s.politique.maitre.indexOf(e);
      s.regimes!.contestations[e] = [[i, "class:workers", "edict:tax:grain", degre, s.year - 1, degre]];
      const vus: string[] = [];
      appliquerLesFaits(s, s.year, [fait(genre, force, monde.siteIds[i]!, s.year)], monde, (x) => vus.push(x.kind));
      return { degre: s.regimes!.contestations[e]![0]?.[3] ?? null, vus };
    };
    expect(essai("contest_helped", 1, 2)).toEqual({ degre: 3, vus: ["played_fact"] });
    expect(essai("contest_helped", 0.25, 2)).toEqual({ degre: 2, vus: [] });
    expect(essai("contest_broken", 1, 2).degre).toBe(1);
    expect(essai("contest_broken", 1, 0).degre).toBeNull();

    const s = etat();
    const e = s.states.findIndex((x, q) => x.founded && x.mort === null && s.regimes!.axes[q] && s.politique.maitre.includes(q));
    ecrireLePouvoir(s, e, { axes: { voice: "adults" }, laws: [{ law: "charter", posed: true }] });
    expect(regimeDepuisRangs(s.regimes!.axes[e]!).voice).toBe("adults");
    const i = s.politique.maitre.indexOf(e);
    const charte = () => s.reponses!.traces[i]!.some((t) => t[0] === CLES_DE_TRACES.indexOf("charter"));
    expect(charte()).toBe(true);
    ecrireLePouvoir(s, e, { axes: {}, laws: [{ law: "charter", posed: false }] });
    expect(charte()).toBe(false);
  });

  it("V4-298 : l'édit du personnage qui règne est en vigueur dans l'histoire, comme celui d'un PNJ ; le poser deux fois ne change rien", () => {
    const s = runSimulation(mondes[0]!, { years: 120 }).state;
    const e = s.states.findIndex((x, q) => x.founded && x.mort === null && (s.edits!.enVigueur[q]?.length ?? 9) < 3);
    const la = () => s.edits!.enVigueur[e]!.filter((x) => x.politique === "ban" && x.famille === "spices").length;
    const pose = { politique: "ban", famille: "spices", pose: true } as const;
    ecrireLePouvoir(s, e, { axes: {}, laws: [] }, [pose]);
    ecrireLePouvoir(s, e, { axes: {}, laws: [] }, [pose]);
    expect(la()).toBe(1);
    ecrireLePouvoir(s, e, { axes: {}, laws: [] }, [{ ...pose, pose: false }]);
    expect(la()).toBe(0);
  });
});
