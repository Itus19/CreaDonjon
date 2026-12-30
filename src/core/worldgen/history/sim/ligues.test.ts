import { describe, expect, it } from "vitest";
import { CLES_D_INSTITUTIONS } from "../../societe";
import { grandMonde } from "../grandMondeEssai";
import type { HistoryEvent } from "../simulate";
import { stepDiplomatie } from "./diplomatie";
import { calculerCommerce, travailEconomie } from "./economie";
import { travailGuerres } from "./guerres";
import type { Cause } from "./journal";
import { stepLigues } from "./ligues";
import { blocusDesLigues, ligueDuPacte, uneSeuleCouronne } from "./maisons";
import { diplomatieInitiale, pactesDuPresent, routesOuvertes, sceller } from "./pactes";
import { runSimulation } from "./pas";
import { travailPolitique } from "./politique";

const route = grandMonde();
const monde0 = { ...route, links: [...route.links, ...route.sites.slice(12).map((site, k) => ({ a: route.sites[k]!.id, b: site.id, distanceKm: 40, kind: "road" as const }))] };
const GUILDE = CLES_D_INSTITUTIONS.indexOf("merchant_guild");

/** Trois États vivants de même force, une ville voisine de deux autres, et rien qui les lie. */
function essai() {
  const { state, monde } = runSimulation(monde0, { years: 50 });
  const tp = travailPolitique(state, monde);
  const tg = travailGuerres(monde0, state, monde);
  state.diplomatie = diplomatieInitiale();
  state.year = state.startYear + 1000;
  state.societe!.villes = monde.siteIds.map(() => []);
  state.edits!.enVigueur = state.states.map(() => []);
  state.bandes = [];
  state.successions!.trones = state.states.map(() => null);
  state.guerres.suzerain.fill(-1);
  state.guerres.occupeePar.fill(-1);
  tp.guerre.fill(0);
  tp.enGuerre.fill(0);
  tp.convergence = Infinity;
  const [a, b, c] = state.states.flatMap((s, e) => (s.founded && s.mort === null && tp.capitale[e]! >= 0 ? [e] : [])) as [number, number, number];
  for (const e of [a, b, c]) [tp.pop[e], state.economie.tresor[e], state.states[e]!.stabilite] = [10_000, 1, 0.7];
  // Trois peuples différents dans les trois capitales, et aucune foi commune.
  const p = state.population;
  p.nbParts = 3;
  p.parts = monde.siteIds.flatMap(() => [1, 0, 0]);
  const peupler = (e: number, peuple: number) => { for (let k = 0; k < p.nbParts; k++) p.parts[tp.capitale[e]! * p.nbParts + k] = k === peuple ? 1 : 0; };
  [a, b, c].forEach((e, k) => peupler(e, k));
  delete state.religions;
  const vus: { event: HistoryEvent; cause?: Cause }[] = [];
  const emit = (event: HistoryEvent, cause?: Cause) => void vus.push({ event, ...(cause ? { cause } : {}) });
  const passer = (annees = 5) => {
    for (let k = 0; k < annees; k++) stepLigues(state, ++state.year, 777 + state.year, monde, tp, tg, emit);
  };
  return { state, monde, tp, a, b, c, vus, emit, passer, peupler, corps: () => state.diplomatie!.corps, fins: () => vus.map((v) => v.event).filter((e) => e.kind === "body_ended") };
}
type Monde = ReturnType<typeof essai>;

/** Un pacte de défense à trois, vieux de trente ans. */
function pacte(m: Monde) {
  sceller(m.state, { genre: "defence", membres: [m.a, m.b, m.c] }, m.state.year - 30, () => undefined);
  return m.state.diplomatie!.pactes[0]!;
}

describe("la ligue de défense et la fédération (V4-279, spec §3.4)", () => {
  it("naît d'un pacte à trois qui a tenu vingt ans ; elle survit à son ennemi et à la peur", () => {
    const jeune = essai();
    sceller(jeune.state, { genre: "defence", membres: [jeune.a, jeune.b, jeune.c] }, jeune.state.year, () => undefined);
    jeune.passer();
    expect(jeune.vus).toEqual([]);

    const m = essai();
    const p = pacte(m);
    m.passer();
    expect(m.corps()).toMatchObject([{ genre: "defence_league", membres: [m.a, m.b, m.c], pacte: p.id }]);
    p.contre = m.state.states.findIndex((_, e) => ![m.a, m.b, m.c].includes(e));
    if (p.contre >= 0) m.state.states[p.contre]!.mort = m.state.year;
    for (let k = 0; k < 10; k++) stepDiplomatie(m.state, ++m.state.year, 5, m.tp, m.emit);
    expect(m.state.diplomatie!.pactes).toContain(p);
    expect(p.contre).toBe(-1);
  });

  it("la caisse commune tient à flot un membre en guerre et à court", () => {
    const m = essai();
    pacte(m);
    m.passer(15);
    const caisse = m.corps()[0]!.caisse!;
    expect(caisse).toBeGreaterThan(0);
    [m.state.economie.tresor[m.a], m.tp.enGuerre[m.a]] = [-0.6, 1];
    m.passer();
    expect(m.state.economie.tresor[m.a]).toBeGreaterThan(-0.6);
  });

  it("le plus fort, s'il pèse plus que tous les autres, en fait des tutelles", () => {
    const m = essai();
    pacte(m);
    m.passer();
    m.tp.pop[m.b] = 200_000;
    m.passer();
    expect(m.fins()).toMatchObject([{ body: "defence_league", reason: "hegemon" }]);
    expect([m.state.guerres.suzerain[m.a], m.state.guerres.suzerain[m.c]]).toEqual([m.b, m.b]);
    expect(m.state.diplomatie!.pactes).toEqual([]);
  });

  it("de même peuple, elle devient une fédération : les péages et la monnaie y sont communs ; elle tombe avec son pacte", () => {
    const m = essai();
    const p = pacte(m);
    m.passer(40);
    expect(m.corps()[0]!.genre).toBe("defence_league");
    for (const e of [m.a, m.b, m.c]) m.peupler(e, 0);
    m.passer();
    expect(m.corps()).toMatchObject([{ genre: "federation", pacte: p.id }]);
    expect(m.fins()).toMatchObject([{ reason: "federated" }]);
    expect(routesOuvertes(m.state)![m.a * m.state.states.length + m.c]).toBe(2);
    m.state.monnaie!.prix[m.a] = 1.8;
    m.passer();
    expect(m.state.monnaie!.prix[m.a]).toBeLessThan(1.8);
    m.state.diplomatie!.pactes = [];
    m.passer();
    expect(ligueDuPacte(m.state, p.id)).toBeUndefined();
    expect(m.fins().at(-1)).toMatchObject({ body: "federation", reason: "pact_lost" });
  });
});

describe("la ligue marchande (V4-279, spec §3.4)", () => {
  /** Trois villes marchandes voisines, une à chaque État. */
  function marchande() {
    const m = essai();
    const x = m.monde.siteIds.findIndex((_, i) => m.state.sites[i]!.founded && m.monde.voisins[i]!.filter((j) => m.state.sites[j]!.founded).length >= 3);
    const voisines = m.monde.voisins[x]!.filter((j) => m.state.sites[j]!.founded);
    const villes = [x, voisines[0]!, voisines[1]!];
    villes.forEach((i, k) => {
      m.state.politique.maitre[i] = [m.a, m.b, m.c][k]!;
      m.state.societe!.villes[i] = [[GUILDE, 0.8, 1, 0]];
    });
    return { m, x, villes, dehors: voisines[2]! };
  }

  it("naît quand un trône taxe les villes, et ferme ses routes à qui en occupe une, tant qu'il l'occupe", () => {
    const { m, x, villes, dehors } = marchande();
    m.passer(40);
    expect(m.vus).toEqual([]);
    m.state.edits!.enVigueur[m.a] = [{ politique: "tax", famille: "salt", depuis: 1, cause: "dette", calme: 0 }];
    for (let k = 0; k < 40 && m.corps().length === 0; k++) m.passer();
    expect(m.corps()).toMatchObject([{ genre: "merchant_league" }]);
    expect(new Set(m.corps()[0]!.maisons)).toEqual(new Set(villes));
    expect(blocusDesLigues(m.state)).toBeNull();

    // `dehors` est à un quatrième État, qui occupe une ville de la ligue : la route de `x` à `dehors` se ferme.
    const S = m.state.states.length;
    const d = m.state.states.findIndex((s, e) => ![m.a, m.b, m.c].includes(e) && s.mort === null);
    const e = d >= 0 ? d : m.c;
    m.state.politique.maitre[dehors] = e;
    for (const l of m.state.politique.relation) l.fill(0);
    const t = travailEconomie(m.state, m.monde);
    const lien = t.debut[x]! + m.monde.voisins[x]!.indexOf(dehors);
    calculerCommerce(m.state, m.state.year, m.monde, t);
    expect(t.volume[lien]).toBeGreaterThan(0);
    m.state.guerres.occupeePar[villes[1]!] = e;
    m.passer(1);
    expect(blocusDesLigues(m.state)![x * S + e]).toBe(1);
    calculerCommerce(m.state, m.state.year, m.monde, t);
    expect(t.volume[lien]).toBe(0);
    m.state.guerres.occupeePar.fill(-1);
    m.passer(1);
    expect(blocusDesLigues(m.state)).toBeNull();
  });

  it("finit quand ses guildes tombent, ou qu'un trône en tient plus de la moitié", () => {
    for (const [defaire, reason] of [
      [({ m, villes }: ReturnType<typeof marchande>) => villes.slice(1).forEach((i) => (m.state.societe!.villes[i] = [])), "trade_ruined"],
      [({ m, villes }: ReturnType<typeof marchande>) => villes.forEach((i) => (m.state.politique.maitre[i] = m.a)), "swallowed"],
    ] as const) {
      const cas = marchande();
      cas.m.state.diplomatie!.corps = [{ id: "x", genre: "merchant_league", siege: cas.x, depuis: 1, maisons: [...cas.villes], foi: -1, etat: -1 }];
      defaire(cas);
      cas.m.passer();
      expect(cas.m.fins()).toMatchObject([{ body: "merchant_league", reason }]);
    }
  });
});

describe("l'union de deux couronnes (V4-279, spec §3.4)", () => {
  function union() {
    const m = essai();
    m.state.guerres.suzerain[m.b] = m.a;
    m.state.diplomatie!.corps = [{ id: "succession:1:x:union", genre: "union", siege: m.tp.capitale[m.a]!, depuis: 1, maisons: [m.tp.capitale[m.a]!, m.tp.capitale[m.b]!], foi: -1, etat: -1, membres: [m.a, m.b], regne: m.state.states[m.a]!.reignOrdinal }];
    return m;
  }

  it("tient deux pays sous un trône, sans tutelle dite ; une crise à ce trône les sépare", () => {
    const m = union();
    m.passer();
    expect(uneSeuleCouronne(m.state, m.a, m.b)).toBe(true);
    expect(pactesDuPresent(m.state).some(([genre]) => genre === "tutelage")).toBe(false);
    m.state.successions!.trones[m.a] = { loi: 0, eligibles: 0, mariage: null, trouble: { genre: 1, depuis: m.state.year, jusqua: m.state.year + 9, raison: -1, regne: 1 } };
    m.passer(1);
    expect(m.fins()).toMatchObject([{ body: "union", reason: "crowns_parted" }]);
    expect(m.state.guerres.suzerain[m.b]).toBe(-1);
  });

  it("après deux règnes, les deux pays n'en font plus qu'un, sauf si la carte veut les deux", () => {
    const m = union();
    [m.state.states[m.a]!.passe, m.state.states[m.b]!.passe] = [false, true];
    m.state.states[m.a]!.reignOrdinal += 2;
    m.passer(1);
    expect(m.fins()).toMatchObject([{ reason: "crowns_merged" }]);
    expect(m.state.states[m.b]!.mort).toBe(m.state.year);
    expect(m.state.politique.maitre.includes(m.b)).toBe(false);

    const deux = union();
    [deux.state.states[deux.a]!.passe, deux.state.states[deux.b]!.passe] = [false, false];
    deux.state.states[deux.a]!.reignOrdinal += 5;
    deux.passer(1);
    expect(deux.fins()).toEqual([]);
  });
});
