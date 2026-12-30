import { describe, expect, it } from "vitest";
import { zHistoryPresent } from "../../../schemas/blocks/historySummary";
import { zSettlementBlockData } from "../../../schemas/blocks/settlement";
import { DEGRES } from "../../contestation";
import { rangDuDegre } from "../../envers";
import { enversDeLaPage } from "../../enversEnVille";
import { regimeEnRangs, regimeDepuisRangs } from "../../regimeAxes";
import { CLES_DE_TRACES } from "../../reponses";
import { deriveSeed } from "../../seed";
import { FORMES_DE_SERVITUDE, INTERDITE, RANG_DE_FORME, ADMISE } from "../../servitude";
import { villeAuPresent } from "../../toWorldExport";
import type { AbstractWorld } from "../../world";
import { grandMonde } from "../grandMondeEssai";
import { MONDE_ESSAI } from "../mondeEssai";
import { simulateHistory, type HistoryEvent } from "../simulate";
import { chronicleToTimelineEntries } from "../timeline";
import { travailContestations } from "./contestations";
import { stepEnvers } from "./envers";
import { enversInitial, onSeTait } from "./silence";
import type { WorldSimState } from "./etat";
import { depuisInstantane, versInstantane } from "./instantane";
import { idOf, type SimEvent } from "./journal";
import { avancerDesAnnees, runSimulation } from "./pas";
import { travailPolitique } from "./politique";
import { presentDeLaSimulation } from "./resume";

const base = { ...grandMonde(), politique: "alive" as const };
const vivant = { ...base, ombre: "alive" as const };
const NOUVEAUX = ["crackdown", "coming_to_light", "shadow_feud"];

/** Les contestations tues : combien, et jusqu'où elles sont montées sans se montrer. */
const tues = { vues: 0, hautes: 0 };
/** Une colère déjà haute que personne n'a encore vue. */
let tue: { state: WorldSimState; monde: AbstractWorld; e: number; q: number } | null = null;
const sims = Array.from({ length: 3 }, (_, k) => {
  const graine = { ...vivant, seed: deriveSeed(base.seed, "envers", k) };
  return runSimulation(graine, {
    years: 700,
    onYear: (state) => {
      state.regimes!.contestations.forEach((l, e) => l.forEach(([i, , , degre, , pic], q) => {
        if (state.politique.maitre[i] !== e || !onSeTait(state, i, e)) return;
        tues.vues += 1;
        if (degre <= 1 || pic !== 0) return;
        tues.hautes += 1;
        tue ??= { state: structuredClone(state), monde: graine, e, q };
      }));
    },
  });
});
const journal = sims.flatMap((s) => s.journal);

describe("l'envers dans l'histoire (V4-338)", () => {
  it("au réglage simple, l'histoire et son résumé sont ceux d'avant, à l'octet", () => {
    const absente = simulateHistory(base, { years: 100 });
    const simple = simulateHistory({ ...base, ombre: "simple" }, { years: 100 });
    expect(JSON.stringify(simple)).toBe(JSON.stringify(absente));
    expect(absente.summary!.present?.shadows).toBeUndefined();
    expect(absente.events.some((e) => NOUVEAUX.includes(e.kind) || (e.kind === "band" && e.band === "fugitifs"))).toBe(false);
  });

  it("à graine égale, la même histoire ; des rafles et des comptes, jamais par centaines", () => {
    expect(runSimulation({ ...vivant, seed: deriveSeed(base.seed, "envers", 1) }, { years: 700 }).journal).toEqual(sims[1]!.journal);
    for (const s of sims) {
      const n = s.journal.filter((e) => NOUVEAUX.includes(e.kind)).length;
      expect(n).toBeLessThan(120);
    }
    expect(journal.some((e) => e.kind === "crackdown")).toBe(true);
  });

  it("une rafle dit ce qu'elle visait et ce qui l'a déclenchée, et chaque fait se raconte à la frise", () => {
    const faits = journal.filter((e) => NOUVEAUX.includes(e.kind));
    for (const e of faits) {
      if (e.kind === "crackdown") expect(["denunciation", "new_master", "edict"]).toContain(e.trigger);
      if (e.kind === "coming_to_light") expect(e.year - e.since).toBeGreaterThanOrEqual(10);
      if (e.kind === "shadow_feud") expect(e.deaths).toBeGreaterThanOrEqual(2);
    }
    const chronique = simulateHistory(vivant, { years: 100 });
    for (const x of chronicleToTimelineEntries({ ...chronique, events: faits as HistoryEvent[] }, vivant)) {
      expect(x.summary).not.toMatch(/undefined|null|une chose interdite/);
      expect(x.visibility.level).toBe("gm");
    }
  });

  it("deux villes par État au plus, et presque rien dans l'instantané", () => {
    for (const s of sims) {
      const parEtat = new Map<number, number>();
      for (const v of s.state.envers!.villes) parEtat.set(s.state.politique.maitre[v.ville]!, (parEtat.get(s.state.politique.maitre[v.ville]!) ?? 0) + 1);
      expect(s.state.envers!.villes.length).toBeLessThanOrEqual(3 * s.state.states.length);
      expect(JSON.stringify(s.state.envers).length).toBeLessThan(6_000);
    }
  });

  it("trente fois un an valent trente ans, d'un instantané", () => {
    const monde = { ...vivant, seed: deriveSeed(base.seed, "envers", 0) };
    const depart = depuisInstantane(versInstantane(sims[0]!.state));
    const dUnTrait = avancerDesAnnees(depart, monde, 30);
    let pas = { state: depart, events: [] as SimEvent[] };
    const events: SimEvent[] = [];
    for (let k = 0; k < 30; k++) {
      pas = avancerDesAnnees(pas.state, monde, 1);
      events.push(...pas.events);
    }
    expect(events).toEqual(dUnTrait.events);
    expect(pas.state.envers).toEqual(dUnTrait.state.envers);
  });

  it("là où s'opposer est interdit, la colère monte sans se montrer ni recevoir de réponse", () => {
    expect(tues.vues).toBeGreaterThan(0);
    expect(tues.hautes).toBeGreaterThan(0);
    // La page n'en montre qu'un murmure.
    for (const s of sims) {
      const present = presentDeLaSimulation(s, vivant);
      expect(zHistoryPresent.safeParse(present).success).toBe(true);
      const indice = new Map(s.monde.siteIds.map((id, i) => [id, i]));
      for (const [, , , contests] of present.regimes ?? []) for (const c of contests) {
        const i = indice.get(c[0])!;
        if (onSeTait(s.state, i, s.state.politique.maitre[i]!)) expect(c[4]).toBe(0);
      }
    }
  });
});

describe("la cascade (§6.8)", () => {
  it("le jour où l'emprise tombe, l'échelle est déjà à son vrai degré", () => {
    const { state, monde, e, q } = tue!;
    const [i, groupe, loi, degre] = state.regimes!.contestations[e]![q]!;
    const libre = structuredClone(state);
    // On peut de nouveau parler : le conseil rend une voix aux adultes, et plus rien ne se cache.
    libre.regimes!.axes[e] = regimeEnRangs({ ...regimeDepuisRangs(libre.regimes!.axes[e]!), voice: "adults" });
    libre.reponses!.traces[i] = libre.reponses!.traces[i]!.filter((t) => CLES_DE_TRACES[t[0]] !== "hidden_resistance");
    const apres = avancerDesAnnees(libre, monde, 1);
    const reste = apres.state.regimes!.contestations[e]!.find((c) => c[0] === i && c[1] === groupe && c[2] === loi);
    const ecrite = apres.events.find((x) => x.kind === "contest" && x.siteId === sims[0]!.monde.siteIds[i] && x.group === groupe);
    // En un an, elle se montre au moins au degré d'en dessous de celui qu'elle avait en silence : jamais un murmure.
    const montree = ecrite?.kind === "contest" ? DEGRES.indexOf(ecrite.degree) : (reste?.[5] ?? 0);
    expect(montree).toBeGreaterThanOrEqual(degre - 1);
    expect(montree).toBeGreaterThan(0);
  });
});

/** Deux religions : Grania suit l'Ordre, Vriia les Esprits. */
const DEUX_FOIS: AbstractWorld = {
  ...MONDE_ESSAI,
  ombre: "alive",
  religions: [
    { id: "r-ordre", name: "Ordre du Soleil", kind: "organized", cultureId: "c-grane", centerSiteId: "v-hornver" },
    { id: "r-esprits", name: "Esprits des Vries", kind: "folk", cultureId: "c-vrie", centerSiteId: "v-ostral" },
  ],
  sites: MONDE_ESSAI.sites.map((s) => ({ ...s, religionId: s.stateId === "s-vriia" ? "r-esprits" : "r-ordre" })),
};

describe("un culte proscrit soixante ans (§6.11)", () => {
  const sim = runSimulation(DEUX_FOIS, { years: 100 });
  const state: WorldSimState = structuredClone(sim.state);
  const r = state.religions!;
  const { monde } = sim;
  const e = state.states.findIndex((s) => s.id === "s-grania");
  const tp = travailPolitique(state, monde);
  const tc = travailContestations(DEUX_FOIS, monde);
  const capitale = monde.siteIds.indexOf(state.states[e]!.capitales.at(-1)?.[1] ?? state.states[e]!.capitalSiteId);
  tp.capitale[e] = capitale;
  const ville = state.politique.maitre.findIndex((m, i) => m === e && i !== capitale && state.sites[i]!.founded);
  const [ordre, esprits] = ["r-ordre", "r-esprits"].map((id) => r.ids.indexOf(id)) as [number, number];
  for (let k = 0; k < r.capacite; k++) r.parts[ville * r.capacite + k] = k === ordre ? 0.6 : k === esprits ? 0.4 : 0;
  r.religionDEtat[e] = ordre;
  state.envers = enversInitial();
  const tribunal = CLES_DE_TRACES.indexOf("inquisition");
  for (const i of [capitale, ville]) state.reponses!.traces[i] = [[tribunal, 1, state.year, 0, 0]];
  state.edits = undefined;
  state.vice = undefined;

  const depart = state.year;
  const journal: SimEvent[] = [];
  const degres: number[] = [];
  const passer = (year: number, faits: SimEvent[] = []) => {
    const debut = journal.length;
    journal.push(...faits);
    stepEnvers(state, year, 11, monde, tc, tp, journal, debut, (x, cause) => void journal.push({ ...x, importance: 1, ...(cause ? { cause } : {}) } as SimEvent));
    degres.push(state.envers!.villes.find((v) => v.ville === ville)?.suivis.find((s) => s[0] === "faith:r-esprits")?.[1] ?? -1);
  };
  for (let k = 0; k < 75; k++) passer(depart + k);
  const caches = [...degres];

  it("s'enfonce d'un degré par lecture, et garde toute sa part", () => {
    const vus = caches.filter((d) => d >= 0);
    expect(vus.length).toBeGreaterThanOrEqual(60);
    for (let q = 1; q < vus.length; q++) expect(vus[q]! - vus[q - 1]!).toBeLessThanOrEqual(2);
    expect(vus.at(-1)).toBeGreaterThanOrEqual(rangDuDegre("front"));
    expect(r.parts[ville * r.capacite + esprits]).toBe(0.4);
  });

  it("revient au jour en un pas quand la loi tombe, avec sa cause au journal", () => {
    const an = depart + 75;
    const conversion: SimEvent = { kind: "state_religion", year: an, stateId: "s-grania", religionId: "r-esprits", religionName: "Esprits des Vries", previousId: "r-ordre", importance: 1 } as unknown as SimEvent;
    r.religionDEtat[e] = esprits;
    passer(an, [conversion]);
    const jour = journal.filter((x) => x.kind === "coming_to_light");
    expect(jour).toHaveLength(1);
    expect(jour[0]).toMatchObject({ year: an, siteId: monde.siteIds[ville], ban: "faith:r-esprits", banName: "Esprits des Vries", reason: "law", cause: { kind: "interdit", because: [idOf(conversion)] } });
    expect(an - (jour[0] as { since: number }).since).toBeGreaterThanOrEqual(60);
    expect(degres.at(-1)).toBe(-1);
  });
});

describe("les villages de fugitifs (§6.6)", () => {
  const monde = { ...vivant, seed: deriveSeed(base.seed, "envers", 2) };
  /** Toutes les villes tiennent quatre personnes sur dix, sous une loi qui l'admet, et personne ne garde les chemins. */
  const dure = (): WorldSimState => {
    const s = depuisInstantane(versInstantane(sims[2]!.state));
    s.bandes = [];
    s.servitude!.asservis = s.servitude!.asservis.map(() => 0.4);
    s.servitude!.formes = s.servitude!.formes.map((f) => f.map((x, q) => (q === RANG_DE_FORME.chattel ? ADMISE : x)));
    return s;
  };

  it("une ville à servitude dure en fait naître un, avec sa cause, là où un chemin est mal tenu", () => {
    const depart = dure();
    const { state } = avancerDesAnnees(depart, monde, 12);
    const village = state.bandes!.find((b) => b.genre === "fugitifs");
    expect(village).toBeDefined();
    expect(village!.cause).toBe("fuite");
    expect(village!.liens.length).toBeGreaterThan(0);
    // Le même monde, au réglage simple, n'en a pas.
    const simple = avancerDesAnnees(dure(), { ...monde, ombre: "simple" }, 12).state;
    expect(simple.bandes!.some((b) => b.genre === "fugitifs")).toBe(false);
    expect(simple.envers).toBeUndefined();
  });

  it("assez fort, il prend un bourg faible et fonde un État qui interdit toute servitude", () => {
    const depart = dure();
    const { monde: m } = sims[2]!;
    const origine = m.siteIds.findIndex((_, i) => depart.sites[i]!.founded && depart.politique.maitre[i]! >= 0 && m.voisins[i]!.some((j, v) => depart.sites[j]!.founded && m.voisinsMer[i]![v] !== 1) && depart.states[depart.politique.maitre[i]!]!.capitalSiteId !== m.siteIds[i]);
    const lien = m.voisins[origine]!.find((j, v) => depart.sites[j]!.founded && m.voisinsMer[origine]![v] !== 1)!;
    depart.population.pop[origine] = 400;
    depart.states[depart.politique.maitre[origine]!]!.stabilite = 0.05;
    depart.bandes = [{ id: `bande:${depart.year}:${m.siteIds[origine]}`, genre: "fugitifs", naissance: depart.year, cause: "fuite", because: [], origine, etat: null, liens: [lien], effectif: 900, effectifMax: 900, butin: 90_000, graine: 5, sansContrat: 0, chefs: 0 }];
    const avant = depart.states.length;
    const { state, events } = avancerDesAnnees(depart, monde, 1);
    expect(events.find((x) => x.kind === "band" && x.end === "seigneur")).toMatchObject({ band: "fugitifs" });
    expect(state.states.length).toBeGreaterThan(avant);
    expect(state.servitude!.formes[avant]).toEqual(FORMES_DE_SERVITUDE.map(() => INTERDITE));
  });
});

describe("ce que la page en garde (§6.5 et §6.8)", () => {
  it("la garde payée et les rafles récentes ; une rafle fait descendre d'un degré", () => {
    const histoire = simulateHistory(vivant, { years: 150 });
    const site = vivant.sites[0]!;
    const resume = structuredClone(histoire.summary!);
    const maitre = resume.towns.find((t) => t[0] === site.id)!;
    const etat = resume.present!.states.map((s) => s[0]).find((id) => JSON.stringify(maitre).includes(id))!;
    resume.present!.vice = { ...resume.present!.vice!, states: resume.present!.vice!.states.map((s) => (s[0] === etat ? [s[0], [0, 4, 0, 0], ...s.slice(2)] : s)) as never };
    const page = (shadows: [string, number, string[]][]) => zSettlementBlockData.parse(villeAuPresent(site, { ...resume, present: { ...resume.present!, shadows } }, vivant.cultures));
    const [calme, raflee] = [page([]), page([[etat, 6, []], [site.id, 0, ["vice:gambling"]]])];
    expect(calme.history_present!.shadow).toEqual({});
    expect(raflee.history_present!.shadow).toEqual({ graft: 6, raided: ["vice:gambling"] });
    const degre = (p: typeof calme) => rangDuDegre(enversDeLaPage(p)!.get("vice:gambling")!.degre);
    expect(degre(raflee)).toBeGreaterThan(degre(calme));
  });

  it("un régime qui ne donne aucune voix se tait seulement au réglage vivant", () => {
    const s = sims[0]!.state;
    const e = s.regimes!.axes.findIndex((a, k) => a !== null && s.states[k]!.mort === null);
    const muet = structuredClone(s);
    muet.regimes!.axes[e] = regimeEnRangs({ ...regimeDepuisRangs(s.regimes!.axes[e]!), voice: "none", popular_vote: "never" });
    const i = muet.politique.maitre.indexOf(e);
    muet.reponses!.traces[i] = [[CLES_DE_TRACES.indexOf("hidden_resistance"), 1, 0, 0, 0]];
    expect(onSeTait(muet, i, e)).toBe(true);
    delete muet.envers;
    expect(onSeTait(muet, i, e)).toBe(false);
  });
});
