import { describe, expect, it } from "vitest";
import { empreinteMagique, faitsMagiques } from "../../../nature/empreinte";
import { causesDeMenace } from "../../../threats/threats";
import { CONDUITES, direLaPuissance, GENRES_DE_PUISSANCE, hostile, MAGIE_CONNUE, placeDeLaMagie, PLACES_DE_LA_MAGIE, PRATIQUANTS_POUR_MILLE } from "../../puissances";
import { CLES_DE_TRACES } from "../../reponses";
import { deriveSeed } from "../../seed";
import { grandMonde } from "../grandMondeEssai";
import { magieDuResume, presentDe, presentPourLaVille, puissanceDuResume } from "../present";
import { simulateHistory } from "../simulate";
import { chronicleToTimelineEntries } from "../timeline";
import type { WorldSimState } from "./etat";
import { depuisInstantane, versInstantane } from "./instantane";
import { idOf, indexDuJournal, type SimEvent } from "./journal";
import { avancerDesAnnees, runSimulation } from "./pas";
import { cibleDeMagie, finDeLAnnee, puissancesInitiales, stepPuissances, travailPuissances } from "./puissances";
import { choisirReponse, poidsDe, type Societe } from "./reponses";

type De<K extends SimEvent["kind"]> = Extract<SimEvent, { kind: K }>;
const de = <K extends SimEvent["kind"]>(journal: readonly SimEvent[], kind: K) => journal.filter((e): e is De<K> => e.kind === kind);

const monde = grandMonde();
const mondes = Array.from({ length: 20 }, (_, k) => ({ ...monde, seed: deriveSeed(monde.seed, "puissances", k) }));
const histoires = mondes.map((m) => runSimulation(m, { years: 900 }));

describe("les puissances sur vingt graines (V4-42)", () => {
  it("elles apparaissent, durent et finissent, chacune avec une cause au journal", () => {
    let fins = 0;
    for (const { journal } of histoires) {
      const index = indexDuJournal(journal);
      const venues = de(journal, "power_rise");
      expect(venues.length).toBeGreaterThan(0);
      for (const e of [...venues, ...de(journal, "power_end")]) {
        const cause = e.cause as { kind: string; because: string[] };
        expect(cause.because, idOf(e)).toHaveLength(1);
        expect(index.has(cause.because[0]), cause.because[0]).toBe(true);
      }
      for (const f of de(journal, "power_end")) {
        expect(f.year - f.sinceYear).toBeGreaterThanOrEqual(10);
        fins += 1;
      }
    }
    expect(fins).toBeGreaterThan(20);
    const toutes = histoires.flatMap((h) => de(h.journal, "power_rise"));
    for (const genre of GENRES_DE_PUISSANCE) expect(toutes.some((e) => e.power === genre), genre).toBe(true);
    expect(new Set(histoires.flatMap((h) => de(h.journal, "power_end")).map((e) => e.how)).size).toBe(3);
  });

  it("une seule par région, et jamais trop dans le monde", () => {
    for (const { state, monde: m } of histoires) {
      const regions = state.puissances!.enPlace.map((p) => m.region[p.siege]);
      expect(new Set(regions).size).toBe(regions.length);
      expect(regions.length).toBeLessThanOrEqual(Math.round(m.siteIds.length / 60));
    }
  });
});

describe("ce qu'une puissance hostile fait à sa région", () => {
  /** Le même monde, avec un dragon posé dans une région de la 300e à la 380e année. */
  // La région la plus peuplée l'année d'avant sa venue : cinq lieux par région dans ce monde d'essai.
  let premier = 0;
  runSimulation({ ...monde, seed: 77 }, {
    years: 900,
    couches: ["climat", "recoltes", "population", "economie", "puissances"],
    onYear: (state, year) => {
      if (year - state.startYear !== 299) return;
      const gens = (r: number) => state.population.pop.slice(r * 5, r * 5 + 5).reduce((a, x) => a + x, 0);
      premier = 5 * Array.from({ length: 136 }, (_, r) => r).reduce((a, r) => (gens(r) > gens(a) ? r : a), 0);
    },
  });
  const REGION = [0, 1, 2, 3, 4].map((k) => premier + k);
  function vivre(conduite: (typeof CONDUITES)[number] | null) {
    let dragon: NonNullable<WorldSimState["puissances"]>["enPlace"][number] | null = null;
    const gens: number[] = [];
    const commerce: number[] = [];
    // Les couches qui font du bruit (guerres, crises) restent : les deux histoires ont les mêmes tirages.
    runSimulation({ ...monde, seed: 77 }, {
      years: 900,
      couches: ["climat", "recoltes", "population", "economie", "puissances"],
      onYear: (state, year) => {
        const s = state.puissances!;
        const t = year - state.startYear;
        s.enPlace = s.enPlace.filter((p) => p === dragon);
        if (conduite && t === 300) {
          dragon = { genre: 0, conduite: CONDUITES.indexOf(conduite), siege: state.population.pop.indexOf(Math.max(...REGION.map((i) => state.population.pop[i]))), debut: year, source: `power_rise:${year}:b-1:dragon`, nom: "Vorath" };
          s.enPlace.push(dragon);
        }
        // Il reste jusqu'à ce qu'on l'ôte : sa fin ne dépend pas du dé.
        if (dragon && t > 300 && t < 380 && !s.enPlace.includes(dragon)) s.enPlace.push(dragon);
        if (t === 380) s.enPlace = [];
        gens.push(REGION.reduce((a, i) => a + state.population.pop[i], 0));
        commerce.push(REGION.reduce((a, i) => a + state.economie.ouverture[i], 0));
      },
    });
    return { gens, commerce };
  }
  const sans = vivre(null);

  it("la région perd ses gens et son commerce, puis se repeuple après sa fin", () => {
    const avec = vivre("depopulates");
    expect(avec.gens[299]).toBe(sans.gens[299]);
    expect(avec.gens[380]).toBeLessThan(0.75 * sans.gens[380]);
    expect(avec.commerce[350]).toBeLessThan(0.8 * sans.commerce[350]);
    expect(avec.commerce[390]).toBeCloseTo(sans.commerce[390], 5);
    // Un siècle et demi après, elle a retrouvé presque tout son monde.
    expect(avec.gens[530]).toBeGreaterThan(1.2 * avec.gens[380]);
    expect(avec.gens[530] / sans.gens[530]).toBeGreaterThan(0.85);
  });

  it("qui protège ne coûte rien, qui rançonne coûte moins de gens que qui dépeuple", () => {
    const garde = vivre("protects");
    const rancon = vivre("ransoms");
    expect(garde.gens[380]).toBeCloseTo(sans.gens[380], 5);
    expect(rancon.gens[380]).toBeLessThan(sans.gens[380]);
    expect(rancon.gens[380]).toBeGreaterThan(vivre("depopulates").gens[380]);
  });

  it("au présent, la carte garde ses gens : la convergence n'est pas troublée", () => {
    for (const h of histoires) {
      const { popCarte, horsCarte } = h.monde;
      for (let i = 0; i < popCarte.length; i++) if (!horsCarte[i]) expect(Math.abs(h.state.population.pop[i] - popCarte[i])).toBeLessThanOrEqual(0.5);
    }
  });
});

describe("la magie dans la société", () => {
  const societe = (magie: number): Societe => ({ moeurs: [0, 0, 0, 0, 0, 0], richesse: 0, stabilite: 0, traces: [], vecu: 0, magie });

  it("une ville riche en magie ne répond pas comme une autre à la même épidémie", () => {
    const tirages = Array.from({ length: 2_000 }, (_, k) => k / 2_000);
    const guerit = (magie: number) => tirages.filter((u) => choisirReponse("epidemic", societe(magie), u) === "healing_circle").length / tirages.length;
    expect(guerit(0)).toBe(0);
    expect(guerit(0.7)).toBeGreaterThan(0.2);
  });

  it("et dans de vraies histoires, les cercles de guérison naissent là où l'on pratique la magie", () => {
    // La magie du présent ne dit pas celle d'alors ; mais en moyenne, sur vingt mondes, elle y reste plus haute.
    const rang = CLES_DE_TRACES.indexOf("healing_circle");
    const moyenne = (v: readonly number[]) => v.reduce((a, x) => a + x, 0) / Math.max(1, v.length);
    const avec: number[] = [];
    const sans: number[] = [];
    for (const { state } of histoires) state.sites.forEach((s, i) => s.founded && (state.reponses!.traces[i].some((x) => x[0] === rang) ? avec : sans).push(state.puissances!.magie[i]));
    expect(avec.length).toBeGreaterThan(20);
    expect(moyenne(avec)).toBeGreaterThan(moyenne(sans));
  });

  it("ce qu'une ville est mène sa magie : ses mœurs, une source, une école, un interdit, sa foi", () => {
    const p = { nouveaute: 0, ouverture: 0, piete: 0, source: 0, ecole: 0, interdit: 0, foi: 0, mage: false };
    const base = cibleDeMagie(p);
    for (const plus of [{ nouveaute: 0.5 }, { source: 1 }, { ecole: 1 }, { foi: 1 }, { mage: true }]) expect(cibleDeMagie({ ...p, ...plus })).toBeGreaterThan(base);
    for (const moins of [{ nouveaute: -0.5 }, { piete: 1 }, { interdit: 1 }, { foi: -1 }]) expect(cibleDeMagie({ ...p, ...moins })).toBeLessThan(base);
    expect(cibleDeMagie({ ...p, interdit: 1, nouveaute: -1 })).toBe(0);
    expect(poidsDe({ trace: "conjured_bread", base: 1, magie: 6 }, societe(0))).toBe(0);
  });

  it("la place de la magie, en mots, et la part de gens qui la pratiquent", () => {
    expect([0, 0.2, 0.5, 0.9].map(placeDeLaMagie)).toEqual(["absent", "rare", "known", "everywhere"]);
    expect(PLACES_DE_LA_MAGIE.map((p) => PRATIQUANTS_POUR_MILLE[p])).toEqual([0, 2, 8, 20]);
  });

  it("un sortilège tenté contre une crise tourne parfois mal : des morts, une terre maudite, et la crise pour cause", () => {
    const base = histoires[0];
    const ville = base.monde.siteIds[3];
    const famine: SimEvent = { kind: "famine", year: base.state.year, endYear: null, regionId: "p-0", siteIds: [ville], severity: 0.8, importance: 3 } as SimEvent;
    const essayer = (magie: number) => {
      const t = travailPuissances(mondes[0], base.monde);
      for (let graine = 0; graine < 150; graine++) {
        const state = structuredClone(base.state);
        state.puissances = puissancesInitiales(state, base.monde, t);
        state.puissances.magie[3] = magie;
        const ecrits: SimEvent[] = [];
        stepPuissances(state, state.year, graine, base.monde, t, [famine], (e, cause) => ecrits.push({ ...e, importance: 1, ...(cause ? { cause } : {}) } as SimEvent));
        if (ecrits.some((e) => e.kind === "magic_disaster")) return { state, ecrits };
      }
      return null;
    };
    expect(essayer(MAGIE_CONNUE - 0.01)).toBeNull();
    const { state, ecrits } = essayer(0.9)!;
    expect(ecrits[0]).toMatchObject({ kind: "magic_disaster", siteId: ville, cause: { kind: "sortilege", because: [idOf(famine)] } });
    expect(state.population.pop[3]).toBeLessThan(base.state.population.pop[3]);
    expect(state.puissances!.terres).toHaveLength(1);
    expect(state.puissances!.terres[0].slice(0, 2)).toEqual([3, 0]);
  });
});

describe("une fin", () => {
  it("on abat plus souvent une puissance hostile là où l'on aime les armes et où l'on a des mages", () => {
    const tuees = (force: number, magie: number, h = true) => Array.from({ length: 10_000 }, (_, k) => finDeLAnnee({ hostile: h, force, magie, desert: false }, k / 10_000)).filter((f) => f === "slain").length;
    expect(tuees(0.8, 0.6)).toBeGreaterThan(1.5 * tuees(-0.5, 0));
    expect(tuees(0, 0, false)).toBeLessThan(tuees(0, 0));
    expect(finDeLAnnee({ hostile: true, force: 0, magie: 0, desert: true }, 0.99)).toBe("gone");
  });
});

describe("au présent", () => {
  const chronique = simulateHistory(mondes[1], { years: 400 });
  const resume = chronique.summary!;

  it("la page de la ville dit la puissance, la magie et la terre, et la frise raconte la venue", () => {
    const p = resume.present!.powers![0];
    expect(p, "une puissance en place").toBeDefined();
    const present = presentDe(p[0], resume)!;
    expect(present.puissance).toMatchObject({ seat: true, since: p[3], name: p[4] });
    expect(presentPourLaVille(present).power).toEqual(present.puissance);
    expect(direLaPuissance(present.puissance!)).toContain(p[4]);
    const autre = p[5].find((id) => id !== p[0]);
    if (autre) expect(puissanceDuResume(resume, autre)).toMatchObject({ seat: false, name: p[4] });
    expect(resume.present!.magic!.length).toBeGreaterThan(0);
    expect(magieDuResume({ present: undefined }, p[0])).toBeUndefined();
    const frise = chronicleToTimelineEntries(chronique, mondes[1]);
    expect(frise.some((e) => e.id.startsWith("history:power_"))).toBe(true);
    for (const e of frise.filter((x) => x.id.startsWith("history:power_"))) expect(e.title).not.toMatch(/undefined|null/);
  });

  it("elle marque la magie des terres (V4-98)", () => {
    const faits = faitsMagiques(mondes[1].seed, resume);
    const lieu = faits.find((f) => f.genre === "power" && f.fin === null && resume.presentYear - f.debut > 60) ?? faits.find((f) => f.genre === "marked_place" && f.fin === null)!;
    expect(empreinteMagique(mondes[1], faits, lieu.siteId, resume.presentYear + 30).niveau).not.toBe("none");
  });

  it("une puissance hostile et une terre maudite sont des causes de menace ; un gardien n'en est pas une", () => {
    const ici = mondes[1].sites[10];
    const instantane = { sites: mondes[1].sites, links: [], chronique: [] };
    const causes = (present: Partial<NonNullable<typeof resume.present>>) =>
      causesDeMenace({ ...instantane, resume: { ...resume, towns: [], ruins: [], artefacts: [], present: { towns: [], states: [], regions: [], ...present } } }, { cityId: "page", siteId: ici.id, name: ici.name }, []);
    const rang = (g: (typeof GENRES_DE_PUISSANCE)[number]) => GENRES_DE_PUISSANCE.indexOf(g);
    expect(causes({ powers: [["b-12", rang("undead_lord"), CONDUITES.indexOf("depopulates"), 900, "Marn", ["b-12", ici.id]]] })).toMatchObject([{ kind: "risen_dead", source: { siteId: "b-12" }, cause: { kind: "power", year: 900 } }]);
    expect(causes({ powers: [[ici.id, rang("guardian"), CONDUITES.indexOf("protects"), 900, "Aune", [ici.id]]] })).toEqual([]);
    expect(causes({ hallows: [[ici.id, 0, 950]] })).toMatchObject([{ kind: "cursed_place", cause: { kind: "cursed_land", year: 950 } }]);
    expect(causes({ hallows: [[ici.id, 1, 950]] })).toEqual([]);
    expect(hostile("rules")).toBe(false);
  });

  it("l'histoire continue après le présent : même instantané, même année, et un monde plus ancien reçoit sa magie", () => {
    const garde = depuisInstantane(versInstantane(histoires[1].state));
    const a = avancerDesAnnees(garde, mondes[1], 30);
    expect(avancerDesAnnees(garde, mondes[1], 30).events).toEqual(a.events);
    const ancien = { ...garde };
    delete ancien.puissances;
    expect(avancerDesAnnees(ancien, mondes[1], 1).state.puissances!.magie.some((m) => m > 0)).toBe(true);
  });
});
