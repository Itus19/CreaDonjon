import { describe, expect, it } from "vitest";
import { grandMonde } from "../grandMondeEssai";
import type { AbstractWorld } from "../../world";
import type { HistoryEvent } from "../simulate";
import { CRANS_DU_TRAFIC } from "./crans";
import { travailEconomie } from "./economie";
import type { WorldSimState } from "./etat";
import { ANNEES_DE_FOIRE, stepFoires } from "./foires";
import { depuisInstantane, versInstantane } from "./instantane";
import { lienFerme, traficDuLien } from "./mesures";
import { travailMigrations } from "./migrations";
import { avancerDesAnnees, avancerDUnAn, runSimulation } from "./pas";
import { passagesDe, passagesDeLaSemaine, passagesDuLien, traficAvecPassages } from "./passages";
import { religionPremiere } from "./religions";
import { presentDeLaSimulation } from "./resume";
import { presentDe } from "../present";

const grand = grandMonde();
const world: AbstractWorld = {
  ...grand,
  religions: [
    { id: "r-1", name: "La Voie des Sept", kind: "organized", centerSiteId: "b-40", cultureId: null },
    { id: "r-2", name: "Le Culte du Seuil", kind: "folk", centerSiteId: "b-400", cultureId: null },
  ],
  sites: grand.sites.map((x, i) => ({ ...x, religionId: i < 340 ? "r-1" : "r-2" })),
};
const sim = runSimulation(world, { years: 600 });
const { state, monde } = sim;
const passages = passagesDe(world, monde, state);
/** Un monde où la ville `i` a tout ce qu'il faut pour une foire, et les autres rien. */
const riche = (i: number) => {
  const s: WorldSimState = structuredClone(state);
  s.routes!.foireDepuis = s.sites.map(() => null);
  s.routes!.foireSerie = s.sites.map(() => 0);
  s.economie.richesse[i] = 9;
  return s;
};
const reliee = monde.siteIds.findIndex((_, i) => state.sites[i].founded && new Set(monde.voisins[i]).size >= 2 && state.guerres.occupeePar[i] < 0);

function vivre(s: WorldSimState, annees: number, depart: number, volume: number): HistoryEvent[] {
  const eco = travailEconomie(s, monde);
  const migrations = travailMigrations(monde, monde.peupleIds.length);
  eco.richesseMoyenne = 1;
  eco.volume.fill(volume);
  const events: HistoryEvent[] = [];
  for (let y = depart; y < depart + annees; y++) stepFoires(s, y, monde, eco, migrations, (e) => events.push(e));
  return events.filter((e) => "siteId" in e && e.siteId === monde.siteIds[reliee]);
}

describe("les foires (V4-215)", () => {
  it("une ville riche et bien reliée depuis vingt ans prend sa foire, et la perd après vingt ans maigres", () => {
    const s = riche(reliee);
    const nees = vivre(s, ANNEES_DE_FOIRE + 5, s.year, 3_000);
    expect(nees.map((e) => e.kind)).toEqual(["fair_founded"]);
    expect(nees[0].year - s.year).toBeGreaterThanOrEqual(ANNEES_DE_FOIRE - 5);

    s.economie.richesse[reliee] = 0.5;
    const perdues = vivre(s, ANNEES_DE_FOIRE + 5, s.year + 30, 3_000);
    expect(perdues).toHaveLength(1);
    expect(perdues[0]).toMatchObject({ kind: "fair_lost", since: nees[0].year });
  });

  it("riche sans routes fréquentées, pas de foire", () => {
    expect(vivre(riche(reliee), 60, state.year, 10)).toEqual([]);
  });

  it("dix fois un an donnent le même état que dix ans", () => {
    const instantane = depuisInstantane(versInstantane(state));
    const dix = avancerDesAnnees(instantane, world, 10);
    let pas = instantane;
    for (let k = 0; k < 10; k++) pas = avancerDUnAn(pas, world, pas.year).state;
    expect(pas.routes).toEqual(dix.state.routes);
    expect(pas.economie.richesse).toEqual(dix.state.economie.richesse);
  });
});

describe("le calendrier des passages", () => {
  const avecFoire = structuredClone(state);
  avecFoire.guerres.occupeePar.fill(-1);
  avecFoire.routes!.foireDepuis![reliee] = avecFoire.year - 30;

  it("la foire revient la même semaine deux années de suite", () => {
    const semaines = (annee: number) => passagesDe(world, monde, avecFoire, annee).filter((p) => p.genre === "foire").map((p) => [p.ville, p.semaines]);
    const [a, b] = [semaines(avecFoire.year - 1), semaines(avecFoire.year)];
    expect(a.length).toBeGreaterThan(0);
    expect(new Map(b as [string, number[]][]).get(a[0][0] as string)).toEqual(a[0][1]);
  });

  it("cette semaine-là, la route de la foire est plus passante, d'un cran au plus", () => {
    const foire = passagesDe(world, monde, avecFoire).find((p) => p.genre === "foire")!;
    const { de, vers } = foire.liens[0];
    const lu = traficDuLien(avecFoire, monde, de, vers)!;
    const semaine = passagesDuLien(passagesDeLaSemaine(passagesDe(world, monde, avecFoire), foire.semaines![0]), de, vers);
    const pendant = traficAvecPassages(lu, semaine.map((p) => p.facteur));
    expect(pendant.trafic).toBeGreaterThan(lu.trafic);
    const rang = (c: (typeof CRANS_DU_TRAFIC)[number]) => CRANS_DU_TRAFIC.indexOf(c);
    expect(rang(pendant.cran) - rang(lu.cran)).toBeLessThanOrEqual(1);
    expect(rang(traficAvecPassages({ ...lu, trafic: 1, cran: "desert" }, [100_000]).cran)).toBe(1);
  });

  it("les pèlerins vont au centre de leur religion, et viennent de villes de cette foi", () => {
    const r = state.religions!;
    const pelerinages = passages.filter((p) => p.genre === "pelerinage");
    expect(pelerinages.length).toBeGreaterThan(0);
    for (const p of pelerinages) {
      const k = r.ids.indexOf(p.religionId!);
      expect(r.mort[k]).toBeNull();
      expect(religionPremiere(r, monde.siteIds.indexOf(p.ville))).toBe(k);
      expect(p.liens.some((l) => l.vers === p.ville)).toBe(true);
      for (const l of p.liens) for (const o of l.origines) expect(religionPremiere(r, monde.siteIds.indexOf(o))).toBe(k);
    }
  });

  it("les réfugiés d'une famine en cours partent de la ville frappée, tant qu'elle dure", () => {
    const s = structuredClone(avecFoire);
    s.recoltes.famineDebut.fill(null);
    s.recoltes.famineDebut[reliee] = s.year - 1;
    const fuite = passagesDe(world, monde, s).find((p) => p.genre === "refugies" && p.ville === monde.siteIds[reliee])!;
    expect(fuite).toMatchObject({ semaines: null, fleau: "famine" });
    for (const l of fuite.liens) expect([l.de, l.origines]).toEqual([monde.siteIds[reliee], [monde.siteIds[reliee]]]);
    s.recoltes.famineDebut[reliee] = null;
    expect(passagesDe(world, monde, s).some((p) => p.ville === monde.siteIds[reliee] && p.fleau === "famine")).toBe(false);
  });

  it("personne ne passe sur un lien fermé, et une ville occupée n'a pas de foire", () => {
    for (const p of passages) for (const l of p.liens) expect(lienFerme(state, state.year - 1, monde.siteIds.indexOf(l.de), monde.siteIds.indexOf(l.vers))).toBe(false);
    const s = structuredClone(avecFoire);
    s.guerres.occupeePar[reliee] = 0;
    expect(passagesDe(world, monde, s).some((p) => p.genre === "foire" && p.ville === monde.siteIds[reliee])).toBe(false);
  });

  it("le présent d'une ville garde ceux qui y viennent, avec d'où ils viennent", () => {
    const present = presentDeLaSimulation({ ...sim, state: avecFoire }, world);
    expect(present!.passages!.length).toBeGreaterThan(0);
    const foire = passagesDe(world, monde, avecFoire).find((p) => p.genre === "foire" && world.sites.some((x) => x.id === p.ville));
    if (foire) {
      const site = world.sites.find((x) => x.id === foire.ville)!;
      const ici = presentDe(site.id, { towns: [], states: [], climate: { globalAnomalyC: 0 }, present } as never, site.regionId);
      expect(ici?.passages).toContainEqual({ genre: "foire", weeks: foire.semaines, from: null });
    }
  });
});
