import { describe, expect, it } from "vitest";
import { azgaarToAbstractWorld, zAzgaarExport } from "../../azgaar/import";
import { petiteCarteClimat } from "../../azgaar/petiteCarte";
import { comprend, estUneLangueNee, parentes } from "../../parlers";
import type { AbstractWorld } from "../../world";
import { MONDE_ESSAI } from "../mondeEssai";
import type { HistoryEvent } from "../simulate";
import { chronicleToTimelineEntries } from "../timeline";
import { depuisInstantane, versInstantane } from "./instantane";
import { languesInitiales, PAS_DES_LANGUES, stepLangues, travailLangues, type LanguesSim } from "./langues";
import { ANS_COTE_A_COTE, ANS_COUPEE, NAISSANCES_PAR_SIECLE } from "./naissancesDeLangues";
import { languesDuPresent } from "./languesDuPresent";
import { avancerDesAnnees, runSimulation } from "./pas";

/** V4-381 — une langue naît d'un pays coupé ou d'un marché partagé, et meurt avec sa dernière ville. */

const carte: AbstractWorld = { ...azgaarToAbstractWorld(zAzgaarExport.parse(petiteCarteClimat())), seed: 3, langues: "peoples" };
type Naissance = Extract<HistoryEvent, { kind: "language_born" }>;
type Mort = Extract<HistoryEvent, { kind: "language_died" }>;

/** Un monde fini où seules les langues avancent : pas de foi, d'école ni de valeurs, et des routes qu'on ouvre ou ferme à la main. */
function banc() {
  const world: AbstractWorld = { ...MONDE_ESSAI, langues: "peoples" };
  const { state, monde } = runSimulation(world, { years: 100 });
  const l = (state.langues = languesInitiales(world, monde, state));
  delete state.religions;
  delete state.moeurs;
  delete state.routes;
  state.reponses = undefined;
  state.population.fondeeEn.fill(0);
  const t = travailLangues(world, monde);
  const liens = monde.debutLiens[monde.siteIds.length]!;
  const eco = { debut: monde.debutLiens, volume: new Float64Array(liens), ouvertureLien: new Float64Array(liens).fill(1) };
  const nees: Naissance[] = [];
  const mortes: Mort[] = [];
  let an = 1000;
  const passer = (ans: number) => {
    for (const fin = an + ans; an < fin; ) {
      an += PAS_DES_LANGUES;
      stepLangues(state, an, monde, eco, t, (e) => void (e.kind === "language_born" ? nees.push(e) : e.kind === "language_died" && mortes.push(e)));
    }
  };
  const [granois, vriens] = [monde.peupleIds.indexOf("c-grane"), monde.peupleIds.indexOf("c-vrie")];
  /** Toutes les villes parlent granois ; `i` est la plus petite, `foyer` la plus grande. */
  const tousGranois = () => {
    const debout = monde.siteIds.flatMap((_, i) => (state.sites[i]!.founded ? [i] : []));
    for (const i of debout) l.parle[i] = [[granois, 1]];
    debout.sort((a, b) => state.population.pop[a]! - state.population.pop[b]!);
    return { petite: debout[0]!, foyer: debout.at(-1)!, debout };
  };
  return { world, state, monde, l, eco, passer, nees, mortes, granois, vriens, tousGranois };
}
const premiere = (l: LanguesSim, i: number) => l.liste[l.parle[i]![0]![0]]!;

describe("naître", () => {
  it("un pays coupé trois siècles du foyer de sa langue parle une langue fille", () => {
    const { l, eco, passer, nees, tousGranois } = banc();
    const { foyer, debout } = tousGranois();
    eco.ouvertureLien.fill(0);
    passer(ANS_COUPEE);
    expect(nees).toEqual([]);
    passer(PAS_DES_LANGUES);
    expect(nees.length).toBeGreaterThan(0);
    expect(nees[0]).toMatchObject({ reason: "apart", mothers: [{ key: "c-grane" }], language: { from: "c-grane" } });
    expect(premiere(l, foyer).key).toBe("c-grane");
    const filles = debout.filter((i) => estUneLangueNee(premiere(l, i).key));
    expect(filles).toHaveLength(nees.length);
    // Elle a son nom à elle, et l'on s'y comprend à demi avec sa mère.
    const fille = premiere(l, filles[0]!);
    expect(new Set(l.liste.map((x) => x.name)).size).toBe(l.liste.length);
    expect(comprend(fille, [l.liste.find((x) => x.key === "c-grane")!])).toBe("half");
  });

  it("une route rouverte avant l'heure efface les années de séparation", () => {
    const { eco, passer, nees, tousGranois } = banc();
    tousGranois();
    eco.ouvertureLien.fill(0);
    passer(ANS_COUPEE - PAS_DES_LANGUES);
    eco.ouvertureLien.fill(1);
    passer(PAS_DES_LANGUES);
    eco.ouvertureLien.fill(0);
    passer(ANS_COUPEE);
    expect(nees).toEqual([]);
  });

  it("deux naissances par siècle au plus, et jamais plus de deux langues par peuple", () => {
    const { l, eco, monde, passer, nees, tousGranois } = banc();
    tousGranois();
    eco.ouvertureLien.fill(0);
    passer(2_000);
    for (const e of nees) expect(nees.filter((x) => x.year > e.year - 100 && x.year <= e.year).length).toBeLessThanOrEqual(NAISSANCES_PAR_SIECLE);
    expect(l.liste.length).toBeLessThanOrEqual(2 * monde.peupleIds.length);
  });

  it("deux siècles à parts égales sur un marché font une langue de deux mères", () => {
    const { state, monde, l, passer, nees, tousGranois, granois, vriens } = banc();
    const { foyer } = tousGranois();
    state.population.pop[foyer] = Math.max(5_000, state.population.pop[foyer]!);
    for (let k = 0; k <= ANS_COTE_A_COTE / PAS_DES_LANGUES; k++) {
      expect(nees).toEqual([]);
      l.parle[foyer] = [[granois, 0.51], [vriens, 0.49]];
      passer(PAS_DES_LANGUES);
    }
    expect(nees).toHaveLength(1);
    expect(nees[0]).toMatchObject({ reason: "market", siteId: monde.siteIds[foyer], language: { from: "c-grane", mix: "c-vrie" } });
    // Elle prend la moitié des deux camps, et chacune des deux mères la comprend à demi.
    const nee = premiere(l, foyer);
    expect(l.parle[foyer]![0]![1]).toBeCloseTo(0.5, 6);
    for (const mere of ["c-grane", "c-vrie"]) expect(parentes(nee, l.liste.find((x) => x.key === mere)!)).toBe(true);
  });

  it("quand les places manquent, un marché mûr passe avant des pays coupés plus peuplés", () => {
    const { monde, l, eco, passer, nees, tousGranois, granois, vriens } = banc();
    const { petite, debout } = tousGranois();
    expect(debout.length - 1).toBeGreaterThan(NAISSANCES_PAR_SIECLE);
    monde.port[petite] = 1;
    eco.ouvertureLien.fill(0);
    passer(ANS_COUPEE - ANS_COTE_A_COTE);
    for (let k = 0; k <= ANS_COTE_A_COTE / PAS_DES_LANGUES; k++) {
      expect(nees).toEqual([]);
      l.parle[petite] = [[granois, 0.51], [vriens, 0.49]];
      passer(PAS_DES_LANGUES);
    }
    expect(nees).toHaveLength(NAISSANCES_PAR_SIECLE);
    expect(nees.map((e) => e.reason)).toEqual(["market", "apart"]);
  });
});

describe("mourir", () => {
  it("la dernière ville qui la parlait en change : la langue est morte, et le reste", () => {
    const { state, monde, l, passer, mortes, tousGranois, vriens } = banc();
    const { petite, foyer } = tousGranois();
    l.parle[petite] = [[vriens, 1]];
    passer(PAS_DES_LANGUES);
    expect(mortes).toEqual([]);
    l.parle[petite] = [[monde.peupleIds.indexOf("c-grane"), 1]];
    passer(PAS_DES_LANGUES);
    expect(mortes).toHaveLength(1);
    expect(mortes[0]).toMatchObject({ siteId: monde.siteIds[petite], language: { key: "c-vrie" }, to: { key: "c-grane" } });
    expect(l.liste[vriens]!.dead).toBe(mortes[0]!.year);
    // Des gens de ce peuple arrivent ailleurs : ils n'y ramènent pas la langue morte.
    const p = state.population;
    p.parts[foyer * p.nbParts + vriens] = 0.4;
    passer(PAS_DES_LANGUES);
    expect(l.parle.some((parts, i) => state.sites[i]!.founded && parts.some(([x]) => x === vriens))).toBe(false);
    expect(mortes).toHaveLength(1);
  });

  it("une langue tombée avec sa dernière ville reste celle de la ruine, et le présent le garde", () => {
    const { world, state, monde, l, passer, mortes, tousGranois, vriens } = banc();
    const { petite } = tousGranois();
    l.parle[petite] = [[vriens, 1]];
    passer(PAS_DES_LANGUES);
    state.sites[petite]!.founded = false;
    passer(PAS_DES_LANGUES);
    expect(mortes[0]).toMatchObject({ siteId: monde.siteIds[petite], to: null });
    monde.peuple[petite] = monde.peupleIds.indexOf("c-grane");
    const p = languesDuPresent(state, monde, world, state.presentYear);
    expect(p.peoples[vriens]).toEqual(["c-vrie", "Vriens", null, null, mortes[0]!.year]);
    expect(p.ruins).toContainEqual([vriens, [monde.siteIds[petite]]]);
  });

  it("la langue d'un peuple qui n'a encore vécu nulle part n'est pas morte", () => {
    const { l, passer, mortes, tousGranois } = banc();
    tousGranois();
    passer(5 * PAS_DES_LANGUES);
    expect(mortes).toEqual([]);
    expect(l.liste.every((x) => x.dead === undefined)).toBe(true);
  });
});

describe("dans l'histoire", () => {
  it("l'instantané garde les langues nées et les années de séparation", () => {
    const sim = runSimulation(carte, { years: 600, instantane: true });
    const depart = depuisInstantane(versInstantane(sim.instantane!));
    expect(depart.langues).toMatchObject({ liste: sim.instantane!.langues!.liste, coupees: sim.instantane!.langues!.coupees, cotoient: sim.instantane!.langues!.cotoient });
  });

  it("un instantané de V4-380, sans séparations ni foyers, se reprend", () => {
    const { instantane } = runSimulation(carte, { years: 200, instantane: true });
    const l = instantane!.langues!;
    delete l.coupees;
    delete l.cotoient;
    for (const x of l.liste) delete x.foyer;
    const apres = avancerDesAnnees(instantane!, carte, 2 * PAS_DES_LANGUES).state.langues!;
    expect(apres.coupees).toBeDefined();
    expect(apres.liste.some((x) => x.foyer !== undefined)).toBe(true);
  });

  it("la frise raconte une naissance et une mort", () => {
    const granois = { key: "c-grane", name: "Granois" };
    const nee = { key: "langue:2", name: "Vorane", from: "c-grane" };
    const events = [
      { kind: "language_born", year: 100, siteId: "v-berton", language: nee, mothers: [granois], reason: "apart", importance: 1.5 },
      { kind: "language_died", year: 300, siteId: "v-berton", language: nee, to: granois, importance: 1.5 },
    ];
    const lignes = chronicleToTimelineEntries({ startYear: 0, presentYear: 354, events } as never, MONDE_ESSAI);
    expect(lignes.map((x) => x.title)).toEqual(["Une langue naît à Berton", "Une langue s'éteint"]);
    expect(lignes[0]!.summary).toContain("Ce qu'on parle ici a son nom : la langue Vorane.");
    expect(lignes[1]!.summary).toContain("Plus aucune ville ne parle la langue Vorane.");
  });
});
