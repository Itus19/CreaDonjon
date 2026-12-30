import { describe, expect, it } from "vitest";
import { zSettlementBlockData } from "../../../schemas/blocks/settlement";
import { AXES_DE_PARENTE, CLES_DE_PARENTE, CONDITIONS_DE_PARENTE, deduireLaParente, LOIS_DE_FAMILLE, type LoiDeFamille } from "../../parente";
import { parenteDeLaPage, villeDeParenteDeLaPage } from "../../parenteEnVille";
import { deriveSeed } from "../../seed";
import { villeAuPresent } from "../../toWorldExport";
import { grandMonde } from "../grandMondeEssai";
import { simulateHistory } from "../simulate";
import { chronicleToTimelineEntries } from "../timeline";
import { depuisInstantane, versInstantane } from "./instantane";
import type { SimEvent } from "./journal";
import { INTIMATE_AXES, NB_INTIMES } from "../../intime";
import { MORES_AXES, NB_AXES } from "../../moeurs";
import { CLES_DE_TRACES, CRISES } from "../../reponses";
import { ELIGIBLES } from "../../succession";
import { NB_NOUVELLES_VALEURS, NOUVELLES_VALEURS } from "../../valeurs";
import { foyersInitiaux } from "./foyers";
import { lireLaParente, stepParente, villeDeParenteDeLHistoire, travailParente } from "./parente";
import { avancerDesAnnees, runSimulation } from "./pas";
import { oter, poser } from "./reponses";
import { classesDeLaVille } from "./societe";
import { USURE_MAX } from "./terres";
import { CAPACITE_PAR_HABITANT } from "./monde";

const base = grandMonde();
const vivant = { ...base, parente: "alive" as const };
type Bascule = Extract<SimEvent, { kind: "kinship_shift" }>;
const bascules = (j: readonly SimEvent[]) => j.filter((e): e is Bascule => e.kind === "kinship_shift");
const sims = Array.from({ length: 3 }, (_, k) => runSimulation({ ...vivant, seed: deriveSeed(base.seed, "parente", k) }, { years: 800 }));

describe("la parenté dans l'histoire (V4-328)", () => {
  it("au réglage simple, l'histoire et son résumé sont ceux d'avant, à l'octet", () => {
    const absente = simulateHistory(base, { years: 100 });
    const simple = simulateHistory({ ...base, parente: "simple" }, { years: 100 });
    expect(JSON.stringify(simple)).toBe(JSON.stringify(absente));
    expect(absente.summary!.present?.kinship).toBeUndefined();
  });

  it("chaque bascule porte sa cause, et mène d'un usage à un autre du même axe", () => {
    const toutes = sims.flatMap((s) => bascules(s.journal));
    expect(toutes.length).toBeGreaterThan(20);
    for (const b of toutes) {
      expect([...Object.keys(CONDITIONS_DE_PARENTE), ...Object.keys(LOIS_DE_FAMILLE)]).toContain(b.reason);
      expect(AXES_DE_PARENTE[b.axis]).toContain(b.from);
      expect(AXES_DE_PARENTE[b.axis]).toContain(b.to);
      expect(b.from).not.toBe(b.to);
    }
  });

  it("deux axes ne changent jamais au même pas dans une ville, et chaque axe repart d'où il était", () => {
    for (const s of sims) {
      const vus = new Set<string>();
      const dernier = new Map<string, string>();
      for (const b of bascules(s.journal)) {
        const pas = `${b.siteId}|${b.year}`;
        expect(vus.has(pas)).toBe(false);
        vus.add(pas);
        const axe = `${b.siteId}|${b.axis}`;
        if (dernier.has(axe)) expect(b.from).toBe(dernier.get(axe));
        dernier.set(axe, b.to);
      }
    }
  });

  it("une bascule entre dans la frise avec sa phrase", () => {
    const chronique = simulateHistory({ ...vivant, seed: deriveSeed(base.seed, "parente", 0) }, { years: 800 });
    const b = chronique.events.find((e) => e.kind === "kinship_shift");
    expect(b).toBeDefined();
    const [entree] = chronicleToTimelineEntries({ ...chronique, events: [b!] }, vivant);
    expect(entree!.title).toMatch(/^Les maisons changent d'usage à /);
  });
});

describe("la règle de l'envers sur la page d'une ville (V4-337)", () => {
  it("la page d'un monde vivant porte la marque ; au réglage simple, rien, et l'histoire est la même à l'octet", () => {
    const simple = simulateHistory({ ...base, ombre: "simple" }, { years: 100 });
    const absente = simulateHistory(base, { years: 100 });
    expect(JSON.stringify(simple)).toBe(JSON.stringify(absente));
    const monde = { ...base, ombre: "alive" as const };
    const vive = simulateHistory(monde, { years: 100 });
    const page = (r: typeof vive) => zSettlementBlockData.parse(villeAuPresent(base.sites[0]!, r.summary, base.cultures));
    expect(page(vive).history_present?.shadow).toEqual({});
    expect(page(absente).history_present?.shadow).toBeUndefined();
  });
});

describe("la parenté sur la page d'une ville (V4-328)", () => {
  const { summary } = simulateHistory(vivant, { years: 400 });
  const pages = vivant.sites.map((s) => ({ site: s, page: zSettlementBlockData.parse(villeAuPresent(s, summary, vivant.cultures)) }));

  it("la page et l'histoire lisent les mêmes faits", () => {
    const sim = runSimulation(vivant, { years: 400 });
    const t = travailParente(vivant, sim.monde);
    let pareils = 0;
    let total = 0;
    for (const { site, page } of pages) {
      const i = sim.monde.siteIds.indexOf(site.id);
      if (!sim.state.sites[i]!.founded) continue;
      const lue = villeDeParenteDeLaPage(page)!;
      const vecue = villeDeParenteDeLHistoire(sim.state, sim.monde, t, i, sim.state.presentYear, false);
      expect([lue.couple, lue.terre, lue.hommesAuLoin, lue.affamee]).toEqual([vecue.couple, vecue.terre, vecue.hommesAuLoin, vecue.affamee]);
      const [a, b] = [parenteDeLaPage(page)!, deduireLaParente(vecue).parente];
      total += CLES_DE_PARENTE.length;
      pareils += CLES_DE_PARENTE.filter((x) => a[x] === b[x]).length;
    }
    // La page arrondit au dixième, et ses gens et sa richesse sont ceux de la carte : quelques axes peuvent différer.
    expect(pareils / total).toBeGreaterThan(0.85);
  });

  it("un monde simple n'a pas de parenté sur ses pages", () => {
    const simple = simulateHistory(base, { years: 100 });
    const page = zSettlementBlockData.parse(villeAuPresent(base.sites[0]!, simple.summary, base.cultures));
    expect(page.history_present?.kinship).toBeUndefined();
    expect(parenteDeLaPage(page)).toBeNull();
  });

  it("l'axe écrit par le MJ l'emporte, les autres restent déduits", () => {
    const { page } = pages[0]!;
    const avant = parenteDeLaPage(page)!;
    const cran = avant.descent === "mother" ? "both" : "mother";
    expect(parenteDeLaPage({ ...page, kinship: { descent: cran } })).toEqual({ ...avant, descent: cran });
  });
});

describe("ce que la parenté change à l'histoire (V4-330)", () => {
  // Calculés ici, hors du délai d'un test.
  // Une loi de famille met trente ans à faire l'usage : cela n'arrive que dans un monde sur huit, dont la graine 3.
  const vives = [0, 3].map((k) => runSimulation({ ...vivant, politique: "alive", seed: deriveSeed(base.seed, "parente", k) }, { years: 900 }));
  const depart = runSimulation(vivant, { years: 100, instantane: true });
  const { monde } = depart;
  const ville = depart.state.sites.findIndex((x, i) => x.founded && depart.state.politique.maitre[i]! >= 0);

  /** Une ville dont on fixe les valeurs, l'intime et la terre ; le reste du monde ne bouge pas. */
  function poserLaVille(p: { valeurs: Partial<Record<string, number>>; plusieurs: boolean; terreCourte: boolean }) {
    const state = structuredClone(depart.instantane!);
    state.foyers = foyersInitiaux(monde.siteIds.length);
    const m = state.moeurs!;
    MORES_AXES.forEach((k, a) => (m.villes[ville * NB_AXES + a] = p.valeurs[k] ?? 0));
    INTIMATE_AXES.forEach((k, a) => (m.intimes![ville * NB_INTIMES + a] = k === "couple" && p.plusieurs ? 0.4 : 0));
    NOUVELLES_VALEURS.forEach((k, a) => (m.valeurs![ville * NB_NOUVELLES_VALEURS + a] = p.valeurs[k] ?? 0));
    state.reponses!.traces[ville] = [];
    state.population.pop[ville] = (p.terreCourte ? 1 : 0.7) * (monde.capacite[ville]! / (CAPACITE_PAR_HABITANT * monde.facteurTerre[ville]!));
    state.terres!.usure[ville] = p.terreCourte ? USURE_MAX : 0;
    return state;
  }
  type Etat = ReturnType<typeof poserLaVille>;
  const t = () => travailParente(vivant, monde);
  const paix = new Uint8Array(1_000);
  /** Les bascules de la ville, le monde arrêté autour d'elle, de `de` à `a` années après le présent. */
  function vivre(state: Etat, travail: ReturnType<typeof t>, de: number, a: number) {
    const out: Bascule[] = [];
    const zero = state.startYear + 10 * Math.ceil((state.presentYear - state.startYear) / 10);
    for (let k = de; k <= a; k += 10) stepParente(state, zero + k, monde, travail, paix, (e) => void (e.kind === "kinship_shift" && e.siteId === monde.siteIds[ville] && out.push(e as Bascule)));
    return { out, zero };
  }
  const loi = (state: Etat, cle: LoiDeFamille, year: number) => poser(state, ville, CLES_DE_TRACES.indexOf(cle), 1, year, CRISES.indexOf("revolt"), 0);

  it("une vallée à saturation où la parenté compte passe à plusieurs époux, avec sa cause, et ses naissances baissent", () => {
    const travail = t();
    const avant = poserLaVille({ valeurs: { kinship: 0.6, rank: 0 }, plusieurs: true, terreCourte: false });
    vivre(avant, travail, 0, 20);
    const naissances = avant.foyers!.naissances[ville]!;
    expect(travail.dite[ville]!.parente.unions).toBe("many_wives");
    const pleine = poserLaVille({ valeurs: { kinship: 0.6, rank: 0 }, plusieurs: true, terreCourte: true });
    pleine.foyers = avant.foyers;
    const { out } = vivre(pleine, travail, 30, 400);
    expect(out.find((b) => b.axis === "unions")).toMatchObject({ from: "many_wives", to: "many_husbands", reason: "land_kept_whole", fallen: false });
    expect(pleine.foyers!.naissances[ville]).toBeLessThan(naissances);
    expect(pleine.foyers!.sansAttaches[ville]).toBe(0);
  });

  it("une seule union : la loi crée l'écart, puis, tenue trente ans, l'usage bascule ; levée avant, il ne bouge pas", () => {
    const noble = { valeurs: { rank: 0.8 }, plusieurs: true, terreCourte: false };
    const state = poserLaVille(noble);
    const travail = t();
    const { zero } = vivre(state, travail, 0, 20);
    expect(state.foyers!.sansAttaches[ville]).toBeGreaterThan(0);
    loi(state, "one_spouse", zero + 30);
    // L'écart : l'usage reste, la loi pèse.
    expect(lireLaParente(state, monde, travail, ville, zero + 50, false)).toMatchObject({ parente: { unions: "many_wives" }, lois: { one_spouse: 20 } });
    expect(vivre(state, travail, 30, 50).out.filter((b) => b.axis === "unions")).toEqual([]);
    const { out } = vivre(state, travail, 60, 60);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ axis: "unions", from: "many_wives", to: "one", reason: "one_spouse", fallen: false, year: zero + 60 });

    const levee = poserLaVille(noble);
    const autre = t();
    vivre(levee, autre, 0, 20);
    loi(levee, "one_spouse", zero + 30);
    vivre(levee, autre, 30, 50);
    oter(levee, ville, "one_spouse");
    expect(vivre(levee, autre, 60, 200).out.filter((b) => b.axis === "unions")).toEqual([]);
  });

  it("le partage forcé d'une terre qui manque amincit « qui possède », au profit de « qui travaille »", () => {
    const state = poserLaVille({ valeurs: {}, plusieurs: false, terreCourte: true });
    const avant = classesDeLaVille(state, monde, ville, false);
    loi(state, "equal_shares", state.startYear - 40);
    vivre(state, t(), 0, 120);
    const apres = classesDeLaVille(state, monde, ville, false);
    expect(state.foyers!.morcele[ville]).toBeGreaterThan(0.2);
    expect(apres[0]).toBeLessThan(0.8 * avant[0]!);
    expect(apres[0]! + apres[1]!).toBeCloseTo(avant[0]! + avant[1]!, 10);
  });

  it("des lois de famille se réclament et finissent par faire l'usage, là seulement où un pouvoir les donne", () => {
    const journal = vives.flatMap((s) => s.journal);
    const deFamille = (cle: string) => Object.keys(LOIS_DE_FAMILLE).some((l) => cle.endsWith(`trace:${l}`));
    expect(journal.filter((e) => e.kind === "law_demand" && deFamille(e.demand)).length).toBeGreaterThan(0);
    // Sans pouvoir qui les donne, personne ne les vote.
    expect(sims.flatMap((s) => bascules(s.journal)).filter((b) => b.reason in LOIS_DE_FAMILLE)).toEqual([]);
    expect(bascules(journal).filter((b) => b.reason in LOIS_DE_FAMILLE).length).toBeGreaterThan(0);
  });

  it("un trône naît comme les maisons de sa capitale ; une histoire qui reprend part des mêmes foyers ; le réglage éteint les efface", () => {
    const trones = sims.flatMap((s) => s.state.successions!.trones.flatMap((x) => (x ? [ELIGIBLES[x.eligibles]] : [])));
    expect(trones).toContain("men");
    const relu = depuisInstantane(versInstantane(depart.instantane!));
    expect(relu.foyers!.sansAttaches).toHaveLength(monde.siteIds.length);
    loi(relu, "entail", relu.presentYear);
    expect(avancerDesAnnees(relu, vivant, 1).state.foyers).toBeDefined();
    const { state } = avancerDesAnnees(relu, base, 1);
    expect(state.foyers).toBeUndefined();
    expect(state.reponses!.traces[ville]!.some((x) => CLES_DE_TRACES[x[0]] === "entail")).toBe(false);
  });
});
