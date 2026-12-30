import { describe, expect, it } from "vitest";
import { CATALOGUE_DES_CORPS, GENRES_DE_CORPS, nomDuCorps } from "../../corps";
import { CLES_DE_TRACES, type CleDeTrace } from "../../reponses";
import { CLES_D_INSTITUTIONS, type CleDInstitution } from "../../societe";
import { grandMonde } from "../grandMondeEssai";
import type { HistoryEvent } from "../simulate";
import { reprocheDuParjure } from "./contestations";
import { corpsDuPresent, stepCorps } from "./corps";
import { gardeDuLien } from "./garde";
import { idOf, type Cause } from "./journal";
import { arbitrageDesEglises, aUneMaison, ceQueLEgliseFaitAuTrone, convoisArmes, oubliDesSavoirs, parjureDepuis, preteAuLoin } from "./maisons";
import { diplomatieInitiale, rompre, sceller, tientParole } from "./pactes";
import { runSimulation } from "./pas";
import { travailPolitique } from "./politique";

const route = grandMonde();
const monde0 = { ...route, links: [...route.links, ...route.sites.slice(12).map((site, k) => ({ a: route.sites[k]!.id, b: site.id, distanceKm: 40, kind: "road" as const }))] };
const RANG = (cle: CleDInstitution) => CLES_D_INSTITUTIONS.indexOf(cle);

/** Trois villes voisines de deux États, sans aucune institution : rien ne naît tant qu'on ne pose rien. */
function essai() {
  const { state, monde } = runSimulation(monde0, { years: 50 });
  const tp = travailPolitique(state, monde);
  state.diplomatie = diplomatieInitiale();
  state.year = state.startYear + 1000;
  state.societe!.villes = monde.siteIds.map(() => []);
  state.reponses!.traces = monde.siteIds.map(() => []);
  state.edits!.enVigueur = state.states.map(() => []);
  tp.guerre.fill(0);
  const [x] = monde.siteIds.flatMap((_, i) => (state.sites[i]!.founded && monde.voisins[i]!.filter((j) => state.sites[j]!.founded).length >= 2 ? [i] : []));
  const villes = [x!, ...monde.voisins[x!]!.filter((j) => state.sites[j]!.founded).slice(0, 2)] as [number, number, number];
  const [a, b] = state.states.flatMap((s, e) => (s.founded && s.mort === null ? [e] : [])) as [number, number];
  // Un seul peuple ; les villes d'essai à deux États, avec chacun un trésor.
  const p = state.population;
  for (const i of villes) for (let k = 0; k < p.nbParts; k++) p.parts[i * p.nbParts + k] = k === 0 ? 1 : 0;
  [state.politique.maitre[villes[0]], state.politique.maitre[villes[1]], state.politique.maitre[villes[2]]] = [a, a, b];
  for (const e of [a, b]) [state.economie.tresor[e], state.states[e]!.stabilite] = [1, 0.7];
  const vus: { event: HistoryEvent; cause?: Cause }[] = [];
  const emit = (event: HistoryEvent, cause?: Cause) => void vus.push({ event, ...(cause ? { cause } : {}) });
  const poser = (cle: CleDInstitution, force = 0.8, depuis = 100) => villes.forEach((i, q) => state.societe!.villes[i]!.push([RANG(cle), force, state.year - depuis - q, 0]));
  const tracer = (i: number, cle: CleDeTrace) => state.reponses!.traces[i]!.push([CLES_DE_TRACES.indexOf(cle), 1, state.year, 0] as never);
  const passer = (annees = 5) => {
    for (let k = 0; k < annees; k++) stepCorps(state, ++state.year, 777 + state.year, monde, tp, [], emit);
  };
  const fins = () => vus.map((v) => v.event).filter((e) => e.kind === "body_ended");
  return { state, monde, tp, villes, a, b, vus, emit, poser, tracer, passer, fins, corps: () => state.diplomatie!.corps };
}

/** Une foi de plus, à elle seule dans ces villes. */
function croire(m: ReturnType<typeof essai>, villes: readonly number[], k = 0) {
  m.state.religions = m.state.religions ?? { ids: ["foi-0", "foi-1"], noms: ["La Flamme", "L'Onde"], parent: [-1, -1], racine: [0, 1], ecarts: [[], []], motif: [-1, -1], naissance: [null, null], mort: [null, null], organisee: [1, 1], capacite: 3, parts: new Array<number>(m.monde.siteIds.length * 3).fill(0), religionDEtat: m.state.states.map(() => -1) };
  const r = m.state.religions;
  for (const i of villes) for (let q = 0; q < r.capacite; q++) r.parts[i * r.capacite + q] = q === k ? 1 : 0;
  return r;
}

describe("les corps qui ne sont d'aucun État (V4-279, spec §3.5)", () => {
  it("la même institution, forte depuis vingt ans dans trois villes de deux États, se donne un siège : la plus ancienne", () => {
    const m = essai();
    m.passer();
    expect(m.vus).toEqual([]);
    m.poser("military_order");
    m.passer();
    expect(m.corps()).toMatchObject([{ genre: "military_order", siege: m.villes[2] }]);
    expect(new Set(m.corps()[0]!.maisons)).toEqual(new Set(m.villes));
    expect(m.vus[0]!.cause).toMatchObject({ kind: "corps", because: [expect.stringContaining("institution_founded")] });
    expect(m.corps()[0]!.id).toBe(idOf(m.vus[0]!.event));
  });

  it("deux villes, un seul État, une institution trop jeune ou trop faible ne suffisent pas", () => {
    const cas: ((m: ReturnType<typeof essai>) => void)[] = [
      (m) => (m.poser("military_order"), (m.state.societe!.villes[m.villes[0]] = [])),
      (m) => (m.poser("military_order"), (m.state.politique.maitre[m.villes[2]] = m.a)),
      (m) => m.poser("military_order", 0.8, 3),
      (m) => m.poser("military_order", 0.4),
    ];
    for (const poser of cas) {
      const m = essai();
      poser(m);
      m.passer();
      expect(m.vus).toEqual([]);
    }
  });

  it("un ordre garde les routes entre ses maisons ; un trône endetté le saisit", () => {
    const m = essai();
    m.poser("military_order");
    const [i, j] = m.villes;
    const avant = gardeDuLien(m.state, i, j);
    m.passer();
    expect(gardeDuLien(m.state, i, j)).toBeGreaterThan(avant);
    const e = m.state.politique.maitre[m.corps()[0]!.siege]!;
    const tenir = () => (m.state.economie.tresor[e] = -1.2);
    for (let k = 0; k < 80 && m.fins().length === 0; k++) {
      tenir();
      m.passer();
    }
    expect(m.fins()[0]).toMatchObject({ body: "military_order", reason: "seized" });
    expect(m.state.economie.tresor[e]).toBeGreaterThan(-1.2);
    expect(aUneMaison(m.state, i, "military_order")).toBe(false);
  });

  it("une Église sacre, arbitre, et jette l'interdit sur un parjure ; elle finit quand sa foi se divise", () => {
    const m = essai();
    const r = croire(m, m.villes);
    [r.religionDEtat[m.a], r.religionDEtat[m.b]] = [0, 0];
    m.poser("temple_order");
    const sans = ceQueLEgliseFaitAuTrone(m.state, m.a, m.villes[0], m.state.year);
    m.passer();
    expect(m.corps()).toMatchObject([{ genre: "church", foi: 0 }]);
    expect(sans).toBe(0);
    expect(ceQueLEgliseFaitAuTrone(m.state, m.a, m.villes[0], m.state.year)).toBeGreaterThan(0);
    expect(arbitrageDesEglises(m.state, m.a, m.b)).toBeLessThan(1);
    m.state.diplomatie!.parjures = [[m.a, m.state.year]];
    expect(ceQueLEgliseFaitAuTrone(m.state, m.a, m.villes[0], m.state.year)).toBeLessThan(0);
    expect(ceQueLEgliseFaitAuTrone(m.state, m.a, m.villes[0], m.state.year + 11)).toBeGreaterThan(0);
    croire(m, m.villes.slice(1), 1);
    [r.parent[1], r.naissance[1]] = [0, m.state.year];
    m.passer();
    expect(m.fins()[0]).toMatchObject({ body: "church", reason: "schism" });
  });

  it("des écoles font une université, ou un cercle là où la magie est connue ; les savoirs s'y usent moins", () => {
    for (const [magie, genre, trace, raison] of [[0, "university", "inquisition", "purged"], [0.8, "circle", "magic_ban", "magic_banned"]] as const) {
      const m = essai();
      m.state.puissances!.magie = m.monde.siteIds.map(() => magie);
      m.poser("school");
      m.passer();
      expect(m.corps()[0]?.genre).toBe(genre);
      expect(oubliDesSavoirs(m.state, m.villes[0])).toBeLessThan(1);
      for (const i of m.villes) m.tracer(i, trace);
      for (const i of m.villes) m.state.societe!.villes[i] = [];
      m.passer();
      expect(m.fins()[0]).toMatchObject({ body: genre, reason: raison });
      expect(oubliDesSavoirs(m.state, m.villes[0])).toBe(1);
    }
  });

  it("des guildes ne s'unissent que sous un traité de commerce ; le crédit passe alors la frontière", () => {
    const m = essai();
    m.poser("merchant_guild");
    for (const i of m.villes) m.state.economie.richesse[i] = 1;
    m.passer();
    expect(m.vus).toEqual([]);
    sceller(m.state, { genre: "trade", membres: [m.a, m.b] }, m.state.year, m.emit);
    m.passer();
    expect(m.corps()[0]?.genre).toBe("guild_league");
    expect(preteAuLoin(m.state, m.villes[2], m.a)).toBe("guild_league");
    const riche = essai();
    riche.poser("merchant_guild");
    for (const i of riche.villes) riche.state.economie.richesse[i] = 2;
    sceller(riche.state, { genre: "trade", membres: [riche.a, riche.b] }, riche.state.year, riche.emit);
    riche.passer();
    expect(preteAuLoin(riche.state, riche.villes[2], riche.a)).toBe("bank");
  });

  it("un monopole donné à une guilde devient une compagnie, qui arme les convois tant que dure sa charte", () => {
    const m = essai();
    m.state.societe!.villes[m.villes[0]]!.push([RANG("merchant_guild"), 0.8, m.state.year - 5, 0]);
    // Le comptoir est à deux étapes au moins : seules les villes d'essai ont un maître.
    m.state.politique.maitre.fill(-1);
    m.state.politique.maitre[m.villes[0]] = m.a;
    const loin = m.monde.voisins[m.villes[1]]!.concat(m.monde.voisins[m.villes[2]]!).find((j) => j !== m.villes[0] && m.state.sites[j]!.founded && !m.monde.voisins[m.villes[0]]!.includes(j))!;
    m.state.politique.maitre[loin] = m.b;
    m.passer();
    expect(m.vus).toEqual([]);
    m.state.edits!.enVigueur[m.a] = [{ politique: "monopoly", famille: "salt", depuis: m.state.year, cause: "dette", calme: 0 }];
    m.passer();
    expect(m.corps()).toMatchObject([{ genre: "chartered_company", etat: m.a, maisons: [m.villes[0], loin] }]);
    expect([convoisArmes(m.state, m.a), convoisArmes(m.state, m.b)]).toEqual([true, false]);
    m.state.edits!.enVigueur[m.a] = [];
    m.passer();
    expect(m.fins()[0]).toMatchObject({ reason: "charter_withdrawn" });
  });

  it("deux Églises en paix tiennent un concile, qui finit avec la paix", () => {
    const m = essai();
    const r = croire(m, m.villes);
    [r.religionDEtat[m.a], r.religionDEtat[m.b]] = [0, 1];
    const eglise = (siege: number, foi: number) => ({ id: `body_founded:1:church:${siege}`, genre: "church" as const, siege, depuis: 1, maisons: [siege, m.villes[2]], foi, etat: -1 });
    m.state.diplomatie!.corps = [eglise(m.villes[0], 0), eglise(m.villes[1], 1)];
    for (const i of m.villes) m.tracer(i, "religious_peace");
    m.poser("temple_order");
    // La seconde foi tient sa ville et la troisième ; la première garde la sienne et la troisième dans le relevé.
    m.state.diplomatie!.corps[0]!.maisons = [m.villes[0], m.villes[0]];
    croire(m, m.villes.slice(1), 1);
    expect(arbitrageDesEglises(m.state, m.a, m.b)).toBe(1);
    m.passer();
    expect(m.corps().map((c) => c.genre)).toContain("council_of_faiths");
    expect(arbitrageDesEglises(m.state, m.a, m.b)).toBeLessThan(1);
    for (const i of m.villes) m.state.reponses!.traces[i] = [];
    m.passer();
    expect(m.fins()[0]).toMatchObject({ body: "council_of_faiths", reason: "council_broken" });
  });
});

describe("la confrérie de pèlerins (V4-279, spec §3.5)", () => {
  it("naît sur le chemin d'un sanctuaire que l'on vient voir de deux pays, et tombe avec lui", () => {
    const m = essai();
    croire(m, m.monde.siteIds.map((_, i) => i));
    m.state.politique.maitre.fill(m.a);
    m.monde.siteIds.forEach((_, i) => i % 2 === 0 && (m.state.politique.maitre[i] = m.b));
    const p = m.state.population.pop;
    p[m.villes[0]] = 2 * Math.max(...p);
    m.passer(25);
    expect(m.vus).toEqual([]);
    m.state.societe!.villes[m.villes[0]]!.push([RANG("temple_order"), 1, m.state.year, 0]);
    m.passer(25);
    expect(m.corps()).toMatchObject([{ genre: "brotherhood", siege: m.villes[0], foi: 0 }]);
    expect(aUneMaison(m.state, m.villes[1], "brotherhood")).toBe(true);
    croire(m, [m.villes[0]], 1);
    m.passer();
    expect(m.fins()[0]).toMatchObject({ body: "brotherhood", reason: "shrine_fallen" });
  });
});

describe("la marque de parjure (V4-279, spec §3.8)", () => {
  it("trente ans, une fois sur deux, personne ne signe avec qui a trahi sa parole", () => {
    const m = essai();
    const signees = () => Array.from({ length: 400 }, (_, g) => tientParole(m.state, m.a, m.state.year, g * 7919)).filter(Boolean).length;
    expect(signees()).toBe(400);
    sceller(m.state, { genre: "truce", membres: [m.a, m.b] }, m.state.year, m.emit);
    rompre(m.state, m.state.diplomatie!.pactes[0]!, m.a, "perjury", m.state.year, [], m.emit);
    expect(parjureDepuis(m.state, m.a, m.state.year)).toBe(0);
    expect(parjureDepuis(m.state, m.b, m.state.year)).toBeNull();
    expect(signees()).toBeGreaterThan(150);
    expect(signees()).toBeLessThan(250);
    m.state.year += 30;
    expect(signees()).toBe(400);
  });

  it("un pacte qui finit sans trahison ne marque personne", () => {
    const m = essai();
    sceller(m.state, { genre: "truce", membres: [m.a, m.b] }, m.state.year, m.emit);
    rompre(m.state, m.state.diplomatie!.pactes[0]!, null, "term", m.state.year, [], m.emit);
    expect(m.state.diplomatie!.parjures).toEqual([]);
  });

  it("son peuple le lui reproche là où le parjure est puni ou impensable, et là seulement", () => {
    const m = essai();
    const reproches = m.monde.siteIds.flatMap((_, i) => {
      if (!m.state.sites[i]!.founded) return [];
      const avant = reprocheDuParjure(m.state, m.monde, m.a, i, m.state.year);
      m.state.diplomatie!.parjures = [[m.a, m.state.year]];
      const apres = reprocheDuParjure(m.state, m.monde, m.a, i, m.state.year);
      m.state.diplomatie!.parjures = [];
      expect(avant).toBe(0);
      return [apres];
    });
    expect(Math.max(...reproches)).toBeGreaterThan(0);
    expect(reproches.every((x) => [0, 0.1, 0.2].includes(x))).toBe(true);
  });
});

describe("les corps dans une histoire entière", { timeout: 30_000 }, () => {
  it("le réglage simple n'en a aucun ; le résumé, la frise et le catalogue se répondent", () => {
    expect(runSimulation(monde0, { years: 300 }).journal.some((e) => e.kind === "body_founded")).toBe(false);
    const s = runSimulation({ ...monde0, diplomatie: "alive" }, { years: 600 });
    for (const [, siege, maisons] of corpsDuPresent(s.state, s.monde, (id) => id)) expect(maisons).toContain(siege);
    for (const g of GENRES_DE_CORPS) expect(CATALOGUE_DES_CORPS[g].fait.length).toBeGreaterThan(10);
    expect(nomDuCorps("university", "Alba")).toBe("Université d'Alba");
  });
});
