import { describe, expect, it } from "vitest";
import { grandMonde } from "../grandMondeEssai";
import { MONDE_ESSAI } from "../mondeEssai";
import { NB_INTIMES, usagesDeLIntime } from "../../intime";
import { NB_AXES } from "../../moeurs";
import type { AbstractWorld } from "../../world";
import { presentDe, presentPourLaVille } from "../present";
import { simulateHistory } from "../simulate";
import { COUCHES } from "./couches";
import type { WorldSimState } from "./etat";
import { depuisInstantane, versInstantane } from "./instantane";
import { ecartDesMoeurs, facteurDeRevolte, melangerMoeurs, moeursInitiales, RAIDEUR_ANNEES, stepMoeurs, travailMoeurs } from "./moeurs";
import { avancerDesAnnees, avancerDUnAn, runSimulation, type Simulation } from "./pas";
import { NB_NOUVELLES_VALEURS, NOUVELLES_VALEURS } from "../../valeurs";

const villes = (s: Simulation) => s.state.moeurs!.villes;
const graine = (seed: number): AbstractWorld => ({ ...MONDE_ESSAI, seed });

/** Fait passer `annees` de mœurs seules sur une copie de l'état. */
function vivre(sim: Simulation, world: AbstractWorld, annees: number, avant: (s: WorldSimState) => void, seed = 1): WorldSimState {
  const state = structuredClone(sim.state);
  state.startYear = state.year;
  avant(state);
  const t = travailMoeurs(sim.monde, state);
  for (let y = state.year; y < state.startYear + annees; y++) stepMoeurs(state, y, seed * 100_003 + y, sim.monde, t);
  return state;
}

/** Donne des mœurs à toutes les villes : l'indice, l'axe, la valeur. */
const poser = (state: WorldSimState, f: (i: number, a: number) => number) => state.sites.forEach((_, i) => { for (let a = 0; a < NB_AXES; a++) state.moeurs!.villes[i * NB_AXES + a] = f(i, a); });

describe("la couche des mœurs (V4-35)", () => {
  it("la même graine donne les mêmes mœurs, une autre graine d'autres mœurs, dans les bornes", () => {
    const a = villes(runSimulation(graine(7), { years: 300 }));
    expect(villes(runSimulation(graine(7), { years: 300 }))).toEqual(a);
    const b = villes(runSimulation(graine(8), { years: 300 }));
    expect(a.reduce((s, v, k) => s + Math.abs(v - b[k]), 0) / a.length).toBeGreaterThan(0.1);
    for (const v of [...a, ...b]) expect(Math.abs(v)).toBeLessThanOrEqual(1);
  });

  it("les villes d'un même peuple partent proches, et deux peuples tirent des mœurs différentes", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 10 });
    const m = moeursInitiales(MONDE_ESSAI, sim.monde, sim.state);
    const [h, b] = ["v-hornver", "v-berton"].map((id) => sim.monde.siteIds.indexOf(id));
    expect(ecartDesMoeurs(m, h, b)).toBeLessThan(0.16);
    expect(m.peuples).toHaveLength(2 * NB_AXES);
    expect(m.peuples.slice(0, NB_AXES)).not.toEqual(m.peuples.slice(NB_AXES));
  });

  it("coupée, la couche ne laisse rien et aucun effet", () => {
    const sans = runSimulation(MONDE_ESSAI, { years: 100, couches: COUCHES.filter((c) => c !== "moeurs") });
    expect(sans.state.moeurs).toBeUndefined();
  });

  it("deux siècles après le départ, une ville isolée a plus divergé de son peuple qu'une ville reliée à lui", () => {
    const seule: AbstractWorld = { ...MONDE_ESSAI, links: MONDE_ESSAI.links.filter((l) => l.a !== "v-hornver" && l.b !== "v-hornver") };
    const ecart = (world: AbstractWorld) => {
      let somme = 0;
      for (let g = 1; g <= 20; g++) {
        const sim = runSimulation(world, { years: 10 });
        const fin = vivre(sim, world, 200, (s) => { s.politique.maitre.fill(-1); poser(s, () => 0); }, g);
        const [h, b] = ["v-hornver", "v-berton"].map((id) => sim.monde.siteIds.indexOf(id));
        somme += ecartDesMoeurs(fin.moeurs!, h, b);
      }
      return somme / 20;
    };
    expect(ecart(seule)).toBeGreaterThan(1.1 * ecart(MONDE_ESSAI));
  });

  it("une ville conquise et tenue cent ans a des mœurs entre celles de ses deux peuples", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 50 });
    const [pellemont, hornver] = ["v-pellemont", "v-hornver"].map((id) => sim.monde.siteIds.indexOf(id));
    const grania = sim.state.states.findIndex((s) => s.id === "s-grania");
    let somme = 0;
    for (let g = 1; g <= 20; g++) {
      const fin = vivre(sim, MONDE_ESSAI, 100, (s) => {
        // Les Vriens à −0,5 partout, les Granois à +0,5 ; Pellemont, vrienne, tombe aux mains de Grania.
        poser(s, (i) => (sim.monde.siteIds[i] === "v-hornver" || sim.monde.siteIds[i] === "v-berton" ? 0.5 : -0.5));
        s.politique.maitre[pellemont] = grania;
        s.politique.maitres[pellemont].push([s.year, grania]);
        s.states[grania].capitalSiteId = "v-hornver";
      }, g);
      const v = fin.moeurs!.villes;
      let part = 0;
      for (let a = 0; a < NB_AXES; a++) part += (v[pellemont * NB_AXES + a] + 0.5) / NB_AXES;
      somme += part;
      expect(hornver).toBeGreaterThanOrEqual(0);
    }
    expect(somme / 20).toBeGreaterThan(0.2);
    expect(somme / 20).toBeLessThan(0.8);
  });

  it("après une conquête par un autre peuple, on se raidit d'abord : la ville se ferme et ne se rapproche pas du maître", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 50 });
    const pellemont = sim.monde.siteIds.indexOf("v-pellemont");
    const grania = sim.state.states.findIndex((s) => s.id === "s-grania");
    const ouverture = (conquise: boolean) => {
      let somme = 0;
      for (let g = 1; g <= 10; g++) {
        const fin = vivre(sim, MONDE_ESSAI, RAIDEUR_ANNEES, (s) => {
          poser(s, () => 0);
          if (!conquise) return;
          s.politique.maitre[pellemont] = grania;
          s.politique.maitres[pellemont].push([s.year, grania]);
        }, g);
        somme += fin.moeurs!.villes[pellemont * NB_AXES + 2];
      }
      return somme / 10;
    };
    expect(ouverture(true)).toBeLessThan(ouverture(false) - 0.05);
  });

  it("deux voisines dont les États se craignent se ferment ; en paix, elles se rapprochent", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 50 });
    const [b, p] = ["v-berton", "v-pellemont"].map((id) => sim.monde.siteIds.indexOf(id));
    const [grania, vriia] = ["s-grania", "s-vriia"].map((id) => sim.state.states.findIndex((s) => s.id === id));
    const suite = (relation: number) => vivre(sim, MONDE_ESSAI, 100, (s) => {
      poser(s, (i) => (i === b || sim.monde.siteIds[i] === "v-hornver" ? 0.4 : -0.4));
      s.politique.maitre[b] = grania;
      s.politique.maitre[p] = vriia;
      s.politique.relation[grania][vriia] = s.politique.relation[vriia][grania] = relation;
    });
    const guerre = suite(-1).moeurs!;
    const paix = suite(0.5).moeurs!;
    expect(ecartDesMoeurs(paix, b, p)).toBeLessThan(ecartDesMoeurs(guerre, b, p));
    expect(guerre.villes[p * NB_AXES + 2]).toBeLessThan(paix.villes[p * NB_AXES + 2]);
  });

  it("les migrants apportent leurs mœurs, au prorata", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 10 });
    const s = structuredClone(sim.state);
    poser(s, (i) => (i === 0 ? 1 : 0));
    melangerMoeurs(s, 1, 0, 300, 100);
    expect(s.moeurs!.villes[NB_AXES]).toBeCloseTo(0.25, 9);
  });

  it("sur un monde de 681 villes, les villes reliées se ressemblent bien plus que les villes éloignées", () => {
    const sim = runSimulation(grandMonde(), { years: 1_000 });
    const m = sim.state.moeurs!;
    const n = sim.monde.siteIds.length;
    const vit = (i: number) => sim.state.sites[i].founded;
    let [proche, np, loin, nl] = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      if (!vit(i)) continue;
      for (const j of sim.monde.voisins[i]) if (vit(j)) { proche += ecartDesMoeurs(m, i, j); np++; }
      const j = (i * 7919 + 337) % n;
      if (j !== i && vit(j) && !sim.monde.voisins[i].includes(j)) { loin += ecartDesMoeurs(m, i, j); nl++; }
    }
    expect(proche / np).toBeLessThan(0.75 * (loin / nl));
  });

  it("des gens épris de liberté ou éloignés de la capitale se révoltent plus, dans les bornes", () => {
    expect(facteurDeRevolte(0.8, 0.15)).toBeGreaterThan(facteurDeRevolte(-0.8, 0.15));
    expect(facteurDeRevolte(0, 0.5)).toBeGreaterThan(facteurDeRevolte(0, 0));
    expect(facteurDeRevolte(1, 1)).toBe(2);
    expect(facteurDeRevolte(-1, 0)).toBe(0.5);
  });

  it("l'instantané garde les mœurs ; un instantané écrit avant elles les reçoit l'année suivante", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 100, instantane: true });
    const relu = depuisInstantane(versInstantane(sim.instantane!));
    expect(relu.moeurs!.villes).toHaveLength(villes(sim).length);
    delete relu.moeurs;
    const suite = avancerDUnAn(relu, MONDE_ESSAI, relu.year);
    expect(suite.state.moeurs!.villes).toHaveLength(villes(sim).length);
    expect(avancerDUnAn(relu, MONDE_ESSAI, relu.year).state.moeurs).toEqual(suite.state.moeurs);
  });
});

describe("les usages de l'intime (V4-49)", () => {
  const intimes = (s: WorldSimState) => s.moeurs!.intimes!;

  it("à graine fixe, dans les bornes, et chaque peuple a les siens", () => {
    const a = runSimulation(graine(7), { years: 300 });
    expect(intimes(runSimulation(graine(7), { years: 300 }).state)).toEqual(intimes(a.state));
    expect(intimes(a.state)).toHaveLength(a.monde.siteIds.length * NB_INTIMES);
    for (const v of intimes(a.state)) expect(Math.abs(v)).toBeLessThanOrEqual(1);
    expect(intimes(runSimulation(graine(8), { years: 300 }).state)).not.toEqual(intimes(a.state));
  });

  it("les migrants apportent leurs usages, au prorata", () => {
    const s = structuredClone(runSimulation(MONDE_ESSAI, { years: 10 }).state);
    for (let a = 0; a < NB_INTIMES; a++) { intimes(s)[a] = 1; intimes(s)[NB_INTIMES + a] = 0; }
    melangerMoeurs(s, 1, 0, 300, 100);
    for (let a = 0; a < NB_INTIMES; a++) expect(intimes(s)[NB_INTIMES + a]).toBeCloseTo(0.25);
  });

  it("les mœurs les attirent : une ville pieuse et obéissante finit par arranger les unions et se méfier du plaisir", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 10 });
    const moyenne = (signe: 1 | -1, axe: number) => {
      let somme = 0;
      for (let g = 1; g <= 10; g++) {
        const fin = vivre(sim, MONDE_ESSAI, 200, (s) => { s.politique.maitre.fill(-1); poser(s, (_, a) => (a === 1 ? -signe : a === 3 ? signe : 0)); intimes(s).fill(0); }, g);
        for (let i = 0; i < sim.monde.siteIds.length; i++) somme += intimes(fin)[i * NB_INTIMES + axe];
      }
      return somme;
    };
    expect(moyenne(1, 1)).toBeLessThan(moyenne(-1, 1));
    expect(moyenne(1, 3)).toBeLessThan(moyenne(-1, 3));
  });

  it("un instantané écrit avant eux les reçoit l'année suivante, sans changer ses mœurs", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 50, instantane: true });
    const ancien = structuredClone(sim.instantane!);
    delete ancien.moeurs!.intimes;
    const relu = depuisInstantane(versInstantane(ancien));
    const suite = avancerDUnAn(relu, MONDE_ESSAI, relu.year);
    expect(intimes(suite.state)).toHaveLength(sim.monde.siteIds.length * NB_INTIMES);
    expect(suite.state.moeurs!.villes).toEqual(avancerDUnAn(depuisInstantane(versInstantane(sim.instantane!)), MONDE_ESSAI, relu.year).state.moeurs!.villes);
  });

  it("le résumé les garde pour chaque ville qui vit, et la page de la ville les reçoit", () => {
    const resume = simulateHistory(MONDE_ESSAI, { years: 200 }).summary!;
    const siteId = resume.present!.intimates![0]![0];
    const present = presentDe(siteId, resume)!;
    expect(present.intimes).toHaveLength(NB_INTIMES);
    expect(presentPourLaVille(present).intimates).toEqual(present.intimes);
    expect(usagesDeLIntime(presentPourLaVille(present))).not.toBeNull();
  });
});

describe("les valeurs nouvelles (V4-270, specs/societes.md §1.2)", () => {
  const valeurs = (s: WorldSimState) => s.moeurs!.valeurs!;
  const V = NB_NOUVELLES_VALEURS;

  it("à graine fixe, dans les bornes, pour chaque ville et chaque peuple", () => {
    const a = runSimulation(graine(7), { years: 300 });
    expect(valeurs(a.state)).toHaveLength(a.monde.siteIds.length * V);
    expect(a.state.moeurs!.valeursDesPeuples).toHaveLength(a.monde.peupleIds.length * V);
    expect(valeurs(runSimulation(graine(7), { years: 300 }).state)).toEqual(valeurs(a.state));
    expect(valeurs(runSimulation(graine(8), { years: 300 }).state)).not.toEqual(valeurs(a.state));
    for (const v of valeurs(a.state)) expect(Math.abs(v)).toBeLessThanOrEqual(1);
  });

  it("elles ne touchent ni aux mœurs ni à l'intime : sans elles, les mêmes mœurs et les mêmes axes de l'intime", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 10 });
    const avec = vivre(sim, MONDE_ESSAI, 200, () => {});
    const sans = vivre(sim, MONDE_ESSAI, 200, (s) => { delete s.moeurs!.valeurs; });
    expect(sans.moeurs!.villes).toEqual(avec.moeurs!.villes);
    expect(sans.moeurs!.intimes).toEqual(avec.moeurs!.intimes);
    expect(valeurs(avec)).not.toEqual(valeurs(sim.state));
  });

  it("dix pas d'un an et un pas de dix ans donnent le même état", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 30, instantane: true });
    const depart = depuisInstantane(versInstantane(sim.instantane!));
    const dUnCoup = avancerDesAnnees(depart, MONDE_ESSAI, 10).state;
    let pas = depart;
    for (let k = 0; k < 10; k++) pas = avancerDUnAn(pas, MONDE_ESSAI, pas.year).state;
    expect(pas.moeurs!.valeurs).toEqual(dUnCoup.moeurs!.valeurs);
    expect(pas.moeurs!.villes).toEqual(dUnCoup.moeurs!.villes);
  });

  it("un instantané écrit avant elles les reçoit au premier passage, sans changer ses mœurs ni son intime", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 50, instantane: true });
    const ancien = structuredClone(sim.instantane!);
    delete ancien.moeurs!.valeurs;
    delete ancien.moeurs!.valeursDesPeuples;
    const suite = avancerDUnAn(depuisInstantane(versInstantane(ancien)), MONDE_ESSAI, sim.state.year).state;
    expect(valeurs(suite)).toHaveLength(sim.monde.siteIds.length * V);
    const temoin = avancerDUnAn(depuisInstantane(versInstantane(sim.instantane!)), MONDE_ESSAI, sim.state.year).state;
    expect(suite.moeurs!.villes).toEqual(temoin.moeurs!.villes);
    expect(suite.moeurs!.intimes).toEqual(temoin.moeurs!.intimes);
  });

  it("les migrants les apportent, au prorata", () => {
    const s = structuredClone(runSimulation(MONDE_ESSAI, { years: 10 }).state);
    for (let a = 0; a < V; a++) { valeurs(s)[a] = 1; valeurs(s)[V + a] = 0; }
    melangerMoeurs(s, 1, 0, 300, 100);
    for (let a = 0; a < V; a++) expect(valeurs(s)[V + a]).toBeCloseTo(0.25);
  });

  it("les mœurs les attirent : une ville pieuse finit plus attachée au pur et à l'impur qu'une ville sans foi", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 10 });
    const purete = NOUVELLES_VALEURS.indexOf("purity");
    const moyenne = (signe: 1 | -1) => {
      let somme = 0;
      for (let g = 1; g <= 6; g++) {
        const fin = vivre(sim, MONDE_ESSAI, 300, (s) => { s.politique.maitre.fill(-1); poser(s, (_, a) => (a === 3 ? signe : 0)); valeurs(s).fill(0); }, g);
        for (let i = 0; i < sim.monde.siteIds.length; i++) somme += valeurs(fin)[i * V + purete];
      }
      return somme;
    };
    expect(moyenne(1)).toBeGreaterThan(moyenne(-1));
  });

  it("le résumé les garde par peuple, par État et en écarts par ville ; la page de la ville les reçoit", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 200 });
    const resume = simulateHistory(MONDE_ESSAI, { years: 200 }).summary!;
    const values = resume.present!.values!;
    expect(values.peoples).toHaveLength(sim.monde.peupleIds.length);
    expect(values.states.length).toBeGreaterThan(0);
    for (const [, ecarts] of values.towns) expect(ecarts.length).toBeLessThanOrEqual(V);
    // Chaque ville qui vit retrouve ses valeurs à un dixième près, sauf les petits écarts à sa capitale, qu'on ne garde pas.
    const siteId = resume.present!.intimates![0]![0];
    const present = presentDe(siteId, resume)!;
    expect(present.valeurs).toHaveLength(V);
    expect(presentPourLaVille(present).values).toEqual(present.valeurs);
    const i = sim.monde.siteIds.indexOf(siteId);
    present.valeurs!.forEach((x, a) => expect(Math.abs(x - 10 * valeurs(sim.state)[i * V + a]!)).toBeLessThan(3.5));
  });
});
