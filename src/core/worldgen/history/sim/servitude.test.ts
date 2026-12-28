import { describe, expect, it } from "vitest";
import { CLES_DE_TRACES, CRISES } from "../../reponses";
import { deriveSeed } from "../../seed";
import { ADMISE, admetUneFormeDure, FORMES_DE_SERVITUDE, interditTout, INTERDITE, RANG_DE_FORME, TOLEREE } from "../../servitude";
import { grandMonde } from "../grandMondeEssai";
import type { BandeSim, WorldSimState } from "./etat";
import { depuisInstantane, versInstantane } from "./instantane";
import { eventId, idOf, type SimEvent } from "./journal";
import { avancerDesAnnees, runSimulation, type Simulation } from "./pas";
import { poser } from "./reponses";
import { chanceDeRevolteServile, facteurDeServitude, loiDeDepart, marcheDe, marcheOuvert, stepServitude, travailServitude } from "./servitude";

const CHATTEL = RANG_DE_FORME.chattel;
const TOUT_INTERDIT = FORMES_DE_SERVITUDE.map(() => INTERDITE);
const ESCLAVAGISTE = FORMES_DE_SERVITUDE.map((f) => (f === "chattel" || f === "war_captives" ? ADMISE : INTERDITE));

/** Joue la seule couche de la servitude sur une copie de l'état. */
function vivre(sim: Simulation, evenements: SimEvent[], avant: (s: WorldSimState) => void, graine = 7): { state: WorldSimState; ecrits: SimEvent[] } {
  const state = structuredClone(sim.state);
  avant(state);
  const ecrits: SimEvent[] = [];
  stepServitude(state, state.year, graine, 1, sim.monde, travailServitude(sim.monde), evenements, (e, cause) => ecrits.push({ ...e, importance: 1, ...(cause ? { cause } : {}) } as SimEvent));
  return { state, ecrits };
}
const total = (s: WorldSimState) => s.population.pop.reduce((a, b) => a + b, 0);

describe("la loi de départ (V4-219)", () => {
  const lois = Array.from({ length: 3_000 }, (_, g) => loiDeDepart(g, []));
  it("sans mœurs, une forme dure est admise une fois sur trois et tolérée une fois sur trois ; le servage et la corvée, une fois sur deux", () => {
    for (const f of ["chattel", "war_captives", "penal_labour"] as const) {
      for (const statut of [INTERDITE, TOLEREE, ADMISE]) expect(lois.filter((l) => l[RANG_DE_FORME[f]] === statut).length / lois.length, f).toBeCloseTo(1 / 3, 1);
    }
    for (const f of ["serfdom", "corvee"] as const) expect(lois.filter((l) => l[RANG_DE_FORME[f]] === ADMISE).length / lois.length, f).toBeCloseTo(0.5, 1);
  });
  it("une société de liberté et d'entraide possède moins souvent des gens", () => {
    const libre = Array.from({ length: 1_000 }, (_, g) => loiDeDepart(g, [0, 0.8, 0, 0, 0.8, 0])).filter((l) => l[CHATTEL] === ADMISE).length;
    const dure = Array.from({ length: 1_000 }, (_, g) => loiDeDepart(g, [0, -0.8, 0, 0, -0.8, 0])).filter((l) => l[CHATTEL] === ADMISE).length;
    expect(libre).toBeLessThan(dure / 2);
  });
});

describe("la couche de la servitude (V4-219)", () => {
  // Un monde en damier : la route seule n'a pas de carrefour.
  const route = grandMonde();
  const base = { ...route, links: [...route.links, ...route.sites.slice(12).map((site, k) => ({ a: route.sites[k]!.id, b: site.id, distanceKm: 40, kind: "road" as const }))] };
  const mondes = Array.from({ length: 20 }, (_, k) => ({ ...base, seed: deriveSeed(base.seed, "servitude", k) }));
  /** Par monde : les hausses sans entrée datée, et les villes qu'une prise a remplies. */
  const hausses = { toutes: 0, sansEntree: 0, parUnePrise: 0 };
  const longues = mondes.map((m) => {
    let avant: number[] = [];
    return runSimulation(m, {
      years: 600,
      onYear: (state, year) => {
        const s = state.servitude!;
        s.asservis.forEach((a, i) => {
          if (avant.length === 0 || a <= avant[i] + 1e-9) return;
          hausses.toutes += 1;
          if (s.entreeEn[i] !== year) hausses.sansEntree += 1;
          if (s.entreeEn[i] === year && s.source[i]?.startsWith("town_taken:")) hausses.parUnePrise += 1;
        });
        avant = [...s.asservis];
      },
    });
  });

  it("sur vingt graines, la part d'une ville ne monte jamais sans une entrée datée, et des guerres gagnées la font monter", () => {
    expect(hausses.toutes).toBeGreaterThan(0);
    expect(hausses.sansEntree).toBe(0);
    expect(hausses.parUnePrise).toBeGreaterThan(0);
  });

  it("là où l'esclavage est interdit, aucun marché n'est ouvert : la traite se cache", () => {
    let ouverts = 0;
    let caches = 0;
    for (const { state, monde } of longues) {
      for (let i = 0; i < monde.siteIds.length; i++) {
        const marche = marcheDe(state, monde, i);
        const e = state.politique.maitre[i];
        const statut = e < 0 ? TOLEREE : state.servitude!.formes[e]![CHATTEL];
        if (marche === "open") expect(statut).toBe(ADMISE);
        if (marche === "hidden") expect(statut).not.toBe(ADMISE);
        ouverts += marche === "open" ? 1 : 0;
        caches += marche === "hidden" ? 1 : 0;
      }
    }
    expect(ouverts).toBeGreaterThan(0);
    expect(caches).toBeGreaterThan(0);
  });

  it("chaque révolte servile, chaque abolition et chaque retour a sa cause, et celle qu'il nomme est au journal", () => {
    const vus = { servile_revolt: 0, abolition: 0, servitude_restored: 0 };
    for (const sim of longues) {
      const ids = new Set(sim.journal.map(idOf));
      for (const e of sim.journal) {
        if (e.kind !== "servile_revolt" && e.kind !== "abolition" && e.kind !== "servitude_restored") continue;
        vus[e.kind] += 1;
        expect(e.cause, idOf(e)).toBeDefined();
        for (const id of e.cause && "because" in e.cause ? e.cause.because : []) expect(ids.has(id), `${idOf(e)} ← ${id}`).toBe(true);
        if (e.kind === "servile_revolt") expect(e.cause).toMatchObject({ kind: "servitude" });
      }
    }
    expect(vus.servile_revolt).toBeGreaterThan(0);
    expect(vus.abolition).toBeGreaterThan(0);
  });

  // Deux États voisins, et une ville que le second vient de perdre.
  const sim = longues[0]!;
  const maitre = sim.state.politique.maitre;
  const perdant = sim.state.states.findIndex((s, e) => s.founded && maitre.filter((m) => m === e).length > 1);
  const gagnant = sim.state.states.findIndex((s, e) => s.founded && e !== perdant && maitre.filter((m) => m === e).length > 1);
  const prise = maitre.findIndex((m, i) => m === perdant && sim.state.sites[i]!.founded && sim.state.states[perdant]!.capitalSiteId !== sim.monde.siteIds[i]);
  const cession: SimEvent = { kind: "town_taken", year: sim.state.year - 2, siteId: sim.monde.siteIds[prise]!, fromStateId: sim.state.states[perdant]!.id, toStateId: sim.state.states[gagnant]!.id, importance: 5 };
  const nue = (loi: number[]) => (s: WorldSimState) => {
    s.politique.maitre[prise] = gagnant;
    s.servitude!.formes = s.servitude!.formes.map(() => [...loi]);
    s.servitude!.asservis.fill(0);
    s.recoltes.famineDebut.fill(null);
    // Une année ordinaire : ni fuites ni ventes, qui passent tous les cinq ans.
    s.year += 1;
    // Ni pillards : seule la prise peut remplir une ville.
    s.reponses!.traces = s.reponses!.traces.map(() => []);
  };

  it("le vainqueur esclavagiste emmène une part de la ville prise : personne n'est créé ni perdu, et le vaincu s'en souvient", () => {
    const { state } = vivre(sim, [cession], nue(ESCLAVAGISTE));
    expect(state.population.pop[prise]).toBeCloseTo(0.95 * sim.state.population.pop[prise]!, 3);
    expect(total(state)).toBeCloseTo(total(sim.state), 3);
    const remplies = state.servitude!.asservis.flatMap((a, i) => (a > 0 ? [i] : []));
    expect(remplies.length).toBeGreaterThan(0);
    for (const i of remplies) {
      expect(state.politique.maitre[i]).toBe(gagnant);
      expect(state.servitude!.source[i]).toBe(idOf(cession));
      expect(state.servitude!.origine[i]).toBe(perdant);
    }
    expect(state.guerres.rancunes[perdant]!.at(-1)).toMatchObject({ contre: gagnant, ville: prise, source: idOf(cession) });
    const K = state.population.nbParts;
    for (const i of remplies) expect(state.population.parts.slice(i * K, i * K + K).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
  });

  it("un vainqueur qui l'interdit n'emmène personne", () => {
    const { state } = vivre(sim, [cession], nue(TOUT_INTERDIT));
    expect(state.servitude!.asservis.every((a) => a === 0)).toBe(true);
    expect(state.population.pop).toEqual(sim.state.population.pop);
  });

  describe("les bandes enlèvent des gens (V4-216)", () => {
    const vit = sim.state.sites.map((x) => x.founded);
    const origine = sim.monde.voisins.findIndex((v, i) => vit[i] && v.some((j, k) => vit[j] && sim.monde.voisinsMer[i]![k] === 0));
    const liens = sim.monde.voisins[origine]!.filter((j, k) => vit[j] && sim.monde.voisinsMer[origine]![k] === 0).slice(0, 4);
    const bande = (genre: BandeSim["genre"], effectif = 40): BandeSim => ({ id: "b", genre, naissance: 595, cause: "ruine", because: [], origine, etat: null, liens, effectif, effectifMax: effectif, butin: 0, graine: 1, sansContrat: 0, chefs: 0 });
    /** Une année lente, sans autre prise que celle des bandes. */
    const avec = (loi: number[], bandes: BandeSim[]) => vivre(sim, [], (s) => {
      nue(loi)(s);
      s.politique.maitre[prise] = maitre[prise]!;
      s.politique.maitre = s.politique.maitre.map((m) => (m < 0 ? gagnant : m));
      s.servitude!.source.fill(null);
      s.year = Math.ceil(s.year / 5) * 5;
      s.bandes = bandes;
    }).state;
    const source = eventId("band", 595, sim.monde.siteIds[origine]!);
    const vendues = (s: WorldSimState) => s.servitude!.source.flatMap((x, i) => (x === source ? [i] : []));

    it("elles les vendent dans une seule ville de leur territoire, qui sait d'où ils viennent ; personne n'est créé ni perdu", () => {
      const temoin = avec(ESCLAVAGISTE, []);
      const etat = avec(ESCLAVAGISTE, [bande("brigands")]);
      const [marche, ...autres] = vendues(etat);
      expect(autres).toEqual([]);
      expect([origine, ...liens]).toContain(marche);
      expect(etat.servitude!.asservis[marche!]).toBeGreaterThan(temoin.servitude!.asservis[marche!]!);
      expect(total(etat)).toBeCloseTo(total(temoin), 3);
      // Une bande immense ne vide pas une ville : elle prend sur les routes.
      const immense = avec(ESCLAVAGISTE, [bande("brigands", 1_000_000)]);
      for (const i of [origine, ...liens]) expect(immense.population.pop[i]).toBeGreaterThan(0.98 * temoin.population.pop[i]!);
    });

    it("ni des mercenaires ni des contrebandiers n'enlèvent personne, ni une bande qui n'a personne à qui vendre", () => {
      for (const genre of ["mercenaires", "contrebandiers"] as const) expect(vendues(avec(ESCLAVAGISTE, [bande(genre)]))).toEqual([]);
      expect(avec(TOUT_INTERDIT, [bande("brigands")]).population.pop).toEqual(avec(TOUT_INTERDIT, []).population.pop);
    });
  });

  it("une abolition vide les fers en dix ans, coûte de la stabilité, et une guerre gagnée à crédit peut la défaire", () => {
    const cap = sim.monde.siteIds.indexOf(sim.state.states[gagnant]!.capitales.at(-1)?.[1] ?? "");
    const revolte: SimEvent = { kind: "servile_revolt", year: sim.state.year, siteId: sim.monde.siteIds[cap]!, stateId: sim.state.states[gagnant]!.id, freed: false, deaths: 3, importance: 3 };
    const { state, ecrits } = vivre(sim, [revolte], (s) => {
      nue(ESCLAVAGISTE)(s);
      s.servitude!.asservis[cap] = 0.2;
      s.states[gagnant]!.stabilite = 0.6;
      poser(s, cap, CLES_DE_TRACES.indexOf("abolition"), 1, s.year, CRISES.indexOf("servile_revolt"), 0);
    });
    const edit = ecrits.find((e) => e.kind === "abolition");
    expect(edit).toMatchObject({ stateId: sim.state.states[gagnant]!.id, cause: { kind: "crise", because: [idOf(revolte)] } });
    expect(interditTout(state.servitude!.formes[gagnant]!)).toBe(true);
    expect(state.states[gagnant]!.stabilite).toBeCloseTo(0.5, 6);
    let s = { ...sim, state };
    for (let k = 0; k < 11; k++) s = { ...sim, state: vivre(s, [], (x) => void (x.year += 1)).state };
    expect(s.state.servitude!.asservis[cap]).toBeLessThan(0.02);

    const paix = (year: number): SimEvent => ({ kind: "war_end", year, warYear: year - 3, attackers: [sim.state.states[gagnant]!.id], defenders: [sim.state.states[perdant]!.id], winner: "attackers", siteIds: [], tribute: false, vassal: false, importance: 5 });
    const retours = Array.from({ length: 40 }, (_, g) => vivre(s, [paix(s.state.year)], (x) => void (x.economie.tresor[gagnant] = -1), g)).filter((r) => r.ecrits.some((e) => e.kind === "servitude_restored"));
    expect(retours.length).toBeGreaterThan(2);
    expect(retours.length).toBeLessThan(25);
    for (const r of retours) {
      expect(admetUneFormeDure(r.state.servitude!.formes[gagnant]!)).toBe(true);
      expect(r.state.reponses!.traces[cap]!.some((x) => x[0] === CLES_DE_TRACES.indexOf("abolition"))).toBe(false);
    }
    const riche = Array.from({ length: 40 }, (_, g) => vivre(s, [paix(s.state.year)], (x) => void (x.economie.tresor[gagnant] = 1), g));
    expect(riche.every((r) => r.ecrits.length === 0)).toBe(true);
  });

  it("la révolte servile suit la part, l'instabilité et la faim ; les gens tenus enrichissent la ville", () => {
    const s = structuredClone(sim.state);
    const i = prise;
    const e = s.politique.maitre[i]!;
    s.recoltes.famineDebut[i] = null;
    s.states[e]!.stabilite = 0.5;
    s.servitude!.asservis[i] = 0.1;
    const c = chanceDeRevolteServile(s, i);
    expect(c).toBeGreaterThan(0);
    expect(facteurDeServitude(s, i)).toBeCloseTo(1.03, 9);
    s.servitude!.asservis[i] = 0.2;
    expect(chanceDeRevolteServile(s, i)).toBeCloseTo(2 * c, 9);
    s.recoltes.famineDebut[i] = s.year;
    expect(chanceDeRevolteServile(s, i)).toBeCloseTo(4 * c, 9);
    s.states[e]!.stabilite = 1;
    expect(chanceDeRevolteServile(s, i)).toBe(0);
  });

  it("une ville-marché est riche, admet l'esclavage, et a un port ou trois liens", () => {
    for (const { state, monde } of longues.slice(0, 5)) {
      for (let i = 0; i < monde.siteIds.length; i++) {
        if (!marcheOuvert(state, monde, i)) continue;
        expect(state.economie.richesse[i]).toBeGreaterThan(1.1);
        const vivantes = monde.voisins[i]!.filter((j) => state.sites[j]!.founded).length;
        expect(vivantes >= 3 || monde.voisinsMer[i]!.some((m) => m === 1)).toBe(true);
      }
    }
  });

  it("après le présent, un instantané d'avant ce ticket tire ses lois et reprend ; le même instantané redonne la même année", () => {
    const vieux = structuredClone(longues[1]!.state);
    delete vieux.servitude;
    const a = avancerDesAnnees(vieux, mondes[1]!, 3);
    expect(a.state.servitude!.formes).toHaveLength(a.state.states.length);
    const relu = depuisInstantane(versInstantane(longues[1]!.state));
    expect(avancerDesAnnees(relu, mondes[1]!, 2).state.servitude).toEqual(avancerDesAnnees(relu, mondes[1]!, 2).state.servitude);
  });
});
