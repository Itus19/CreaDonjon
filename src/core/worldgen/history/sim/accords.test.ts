import { describe, expect, it } from "vitest";
import { FAMILLES_NEGOCIEES } from "../../approvisionnement";
import { CATALOGUE_DES_PACTES, direLePacte, GENRES_DE_PACTE, ROUTES_OUVERTES } from "../../pactes";
import { deriveSeed } from "../../seed";
import { grandMonde } from "../grandMondeEssai";
import type { HistoryEvent } from "../simulate";
import { stepAccords } from "./accords";
import { stepGuerres, travailGuerres } from "./guerres";
import { idOf, type Cause, type SimEvent } from "./journal";
import { diplomatieInitiale, lies, partagentLesEaux, paroleEntre, protege, routesOuvertes, type GenreGarde } from "./pactes";
import { apresLaPaix } from "./paix";
import { runSimulation } from "./pas";
import { travailPolitique } from "./politique";

const FER = FAMILLES_NEGOCIEES.indexOf("iron");
const route = grandMonde();
const base = { ...route, links: [...route.links, ...route.sites.slice(12).map((site, k) => ({ a: route.sites[k]!.id, b: site.id, distanceKm: 40, kind: "road" as const }))] };

/** Deux voisins `a` et `b`, un troisième `v` voisin des deux ; rien ne les oppose encore, et rien ne les rapproche. */
function troisVoisins() {
  const { state, monde } = runSimulation({ ...base, diplomatie: "simple" }, { years: 50 });
  const tp = travailPolitique(state, monde);
  state.diplomatie = diplomatieInitiale();
  const S = state.states.length;
  const vivants = state.states.map((s, e) => ({ s, e })).filter(({ s, e }) => s.founded && s.mort === null && tp.capitale[e]! >= 0).map(({ e }) => e);
  const [a, b, v] = vivants as [number, number, number];
  tp.guerre.fill(0);
  tp.voisin.fill(0);
  for (const x of [a, b, v]) for (const y of [a, b, v]) if (x !== y) tp.voisin[x * S + y] = 1;
  state.guerres.suzerain.fill(-1);
  state.guerres.rancunes = state.guerres.rancunes.map(() => []);
  state.climat.secheresseDebut.fill(null);
  delete state.regimes;
  for (const l of state.politique.relation) l.fill(0);
  for (const s of monde.soldes) s.fill(0);
  for (const e of vivants) [tp.pop[e], state.economie.tresor[e], state.states[e]!.stabilite] = [10_000, 1, 0.7];
  const entente = (x: number, y: number, r: number) => (state.politique.relation[x]![y] = state.politique.relation[y]![x] = r);
  const rancune = (x: number, contre: number, poids: number) => state.guerres.rancunes[x]!.push({ contre, ville: -1, poids, source: `war_end:1:${x}` });
  const vus: { event: HistoryEvent; cause?: Cause }[] = [];
  const emit = (event: HistoryEvent, cause?: Cause) => void vus.push({ event, ...(cause ? { cause } : {}) });
  const passer = (annees = 40) => {
    for (let k = 0; k < annees; k++) stepAccords(state, ++state.year, 777 + state.year, monde, tp, emit);
  };
  /** Avance jusqu'au premier pacte de ce genre. */
  const jusqua = (genre: GenreGarde) => {
    for (let k = 0; k < 60 && !state.diplomatie!.pactes.some((p) => p.genre === genre); k++) passer(1);
    return state.diplomatie!.pactes.find((p) => p.genre === genre);
  };
  return { state, monde, tp, S, a, b, v, entente, rancune, vus, emit, passer, jusqua, fin: () => vus.map((x) => x.event).filter((e) => e.kind === "pact_broken").at(-1) };
}
type Monde = ReturnType<typeof troisVoisins>;

/** Pour chaque pacte : ce qui le fait naître, ce qui le finit, et la raison dite. */
const CAS: [GenreGarde, (m: Monde) => void, (m: Monde) => void, string][] = [
  ["offence", (m) => { for (const x of [m.a, m.b]) m.rancune(x, m.v, 1.5); m.entente(m.a, m.b, 0.1); }, (m) => (m.state.guerres.dernierePaix[m.a]![m.v] = m.state.year + 1), "war_over"],
  ["guarantee", (m) => { [m.tp.pop[m.a], m.tp.pop[m.b], m.tp.pop[m.v]] = [5_000, 40_000, 20_000]; m.entente(m.a, m.b, 0.5); m.entente(m.a, m.v, -0.6); }, (m) => (m.tp.pop[m.b] = 5_000), "guarantor_weak"],
  ["passage", (m) => (m.tp.guerre[m.a * m.S + m.v] = m.tp.guerre[m.v * m.S + m.a] = 1), (m) => m.tp.guerre.fill(0), "war_over"],
  ["non_aggression", (m) => { m.tp.pop[m.v] = 40_000; for (const x of [m.a, m.b]) m.entente(x, m.v, -0.6); }, (m) => void (m.state.year += 10), "term"],
  ["trade", (m) => { m.entente(m.a, m.b, 0.25); m.monde.soldes[FER]![m.tp.capitale[m.a]!] = 2; m.monde.soldes[FER]![m.tp.capitale[m.b]!] = -2; }, (m) => m.entente(m.a, m.b, -0.3), "estranged"],
  ["tolls", (m) => { for (const [x, y] of [[m.a, m.b], [m.a, m.v], [m.b, m.v]] as const) m.entente(x, y, 0.4); }, (m) => (m.state.economie.tresor[m.b] = -1), "broke"],
];

describe("les autres pactes entre États (V4-279)", () => {
  it.each(CAS)("%s : naît de sa condition, et finit avec elle", (genre, naitre, finir, raison) => {
    const rien = troisVoisins();
    rien.passer();
    expect(rien.vus).toEqual([]);

    const m = troisVoisins();
    naitre(m);
    const p = m.jusqua(genre);
    expect(p, genre).toBeDefined();
    finir(m);
    m.passer(1);
    expect(m.fin()).toMatchObject({ pact: genre, reason: raison, ended: true });
  });

  it("deux pays d'un même fleuve se partagent l'eau quand elle manque, et cessent si la sécheresse dure", () => {
    const m = troisVoisins();
    m.monde.riviere.fill(1);
    const maitre = m.state.politique.maitre;
    const ici = m.tp.capitale[m.a]!;
    maitre[m.monde.voisins[ici]![0]!] = m.b;
    maitre[ici] = m.a;
    m.state.climat.secheresseDebut[m.monde.region[ici]!] = m.state.year + 1;
    const p = m.jusqua("waters")!;
    expect(p.membres).toContain(m.b);
    expect(p.membres.every((e) => partagentLesEaux(m.state, e))).toBe(true);
    m.passer(p.depuis + 3 - m.state.year);
    expect(m.vus.some((x) => x.event.kind === "pact_broken" && x.event.reason === "long_drought")).toBe(true);
  });

  it("vingt ans de commerce, et la monnaie faible suit la forte ; qu'elle tombe à son tour, et c'est fini", () => {
    const m = troisVoisins();
    m.entente(m.a, m.b, 0.25);
    const monnaie = m.state.monnaie!;
    [monnaie.titre[m.a], monnaie.prix[m.a], monnaie.titre[m.b], monnaie.prix[m.b]] = [0.6, 1.6, 1, 1];
    m.state.diplomatie!.pactes.push({ id: "pact_signed:1:trade:x", genre: "trade", membres: [m.a, m.b], contre: -1, depuis: m.state.year - 20 });
    const p = m.jusqua("coinage")!;
    expect(p.membres).toEqual([m.a, m.b]);
    m.passer(1);
    expect(monnaie.prix[m.a]!).toBeLessThan(1.6);
    monnaie.titre[m.b] = 0.7;
    m.passer(1);
    expect(m.fin()).toMatchObject({ pact: "coinage", reason: "debased" });
  });

  it("deux régimes semblables se rendent leurs fugitifs quand un trône vacille", () => {
    const m = troisVoisins();
    m.state.regimes = { axes: m.state.states.map(() => [1, 0, 0, 0, 0, 0, 0, 0]) } as unknown as NonNullable<typeof m.state.regimes>;
    m.state.states[m.a]!.stabilite = 0.3;
    const p = m.jusqua("extradition")!;
    m.state.regimes!.axes[p.membres[0]!]![0] = 2;
    m.passer(1);
    expect(m.fin()).toMatchObject({ pact: "extradition", reason: "regime_changed" });
  });

  it("qui vit sous une garantie ne signe plus rien, et son garant ne l'attaque pas", () => {
    const m = troisVoisins();
    CAS.find(([g]) => g === "guarantee")![1](m);
    m.jusqua("guarantee");
    expect(protege(m.state, m.a) && lies(m.state, m.a, m.b)).toBe(true);
    for (const x of [m.a, m.b]) m.rancune(x, m.v, 1.5);
    m.passer(30);
    expect(m.state.diplomatie!.pactes.filter((p) => p.membres.includes(m.a)).map((p) => p.genre)).toEqual(["guarantee"]);
  });

  it("une guerre sans vainqueur finit par une trêve jurée ; les captifs se rachètent", () => {
    const m = troisVoisins();
    const ville = m.state.politique.maitre.indexOf(m.b);
    m.state.servitude!.asservis.fill(0);
    [m.state.servitude!.origine[ville], m.state.servitude!.asservis[ville]] = [m.a, 0.2];
    apresLaPaix(m.state, m.a, m.b, true, m.state.year, 1, "war_end:9:x", m.emit);
    expect(m.vus.map((x) => ("pact" in x.event ? x.event.pact : null))).toEqual(["truce", "ransom"]);
    expect(m.state.servitude!.asservis[ville]).toBeCloseTo(0.1);
    const treve = paroleEntre(m.state, m.a, m.b)!;
    expect(treve.jusqua! - treve.depuis).toBeGreaterThanOrEqual(5);
    expect(treve.jusqua! - treve.depuis).toBeLessThanOrEqual(20);
    apresLaPaix(m.state, m.a, m.v, false, m.state.year, 1, "war_end:9:y", m.emit);
    expect(paroleEntre(m.state, m.a, m.v)).toBeUndefined();
  });

  it("seuls le commerce, les péages communs et le passage ouvrent les routes", () => {
    const m = troisVoisins();
    for (const genre of GENRES_DE_PACTE) {
      if (genre === "marriage" || genre === "tutelage" || genre === "ransom") continue;
      m.state.diplomatie!.pactes = [{ id: "x", genre, membres: [m.a, m.b], contre: -1, depuis: 1 }];
      expect((routesOuvertes(m.state)?.[m.a * m.S + m.b] ?? 0) > 0, genre).toBe(ROUTES_OUVERTES.has(genre));
    }
  });

  it("chaque genre du catalogue se dit en français", () => {
    for (const g of GENRES_DE_PACTE) {
      expect(direLePacte(g, ["Aubrac", "Mirval"], "Ostrelande"), g).toMatch(/^[A-ZÉ].*(Aubrac|Mirval)/);
      expect(CATALOGUE_DES_PACTES[g].source).toBe("maison");
    }
  });
});

describe("la parole donnée, dans l'histoire", () => {
  const longues = [0, 1, 2].map((k) => runSimulation({ ...base, seed: deriveSeed(base.seed, "accords", k), diplomatie: "alive" }, { years: 700 }));
  const faits = longues.map((s) => s.journal.filter((e): e is Extract<SimEvent, { kind: "pact_signed" | "pact_broken" }> => e.kind === "pact_signed" || e.kind === "pact_broken"));

  it("plusieurs genres se signent, et chaque fin cite sa signature", () => {
    expect(new Set(faits.flat().filter((e) => e.kind === "pact_signed").map((e) => e.pact)).size).toBeGreaterThan(4);
    for (const l of faits) {
      const connus = new Set(l.filter((e) => e.kind === "pact_signed").map(idOf));
      for (const e of l) if (e.kind === "pact_broken") expect(connus.has(e.cause && "because" in e.cause ? (e.cause.because[0] ?? "") : ""), idOf(e)).toBe(true);
    }
  });

  it("qui trahit une trêve le fait en prenant les armes, et l'autre s'en souvient", () => {
    const m = troisVoisins();
    m.state.diplomatie!.pactes = [{ id: "pact_signed:1:truce:x", genre: "truce", membres: [m.a, m.b], contre: -1, depuis: 1, jusqua: 9_999 }];
    m.entente(m.a, m.b, -1);
    m.rancune(m.a, m.b, 40);
    m.state.guerres.enCours = [];
    m.state.guerres.dernierePaix = m.state.guerres.dernierePaix.map((l) => l.map(() => null));
    const t = travailGuerres(base, m.state, m.monde);
    for (let k = 0; k < 200 && !m.fin(); k++) stepGuerres(m.state, ++m.state.year, 31 * k, m.monde, m.tp, t, m.emit);
    const fin = m.fin();
    expect(fin).toMatchObject({ pact: "truce", reason: "perjury", ended: true });
    expect(m.state.guerres.rancunes.flat().some((r) => r.source === idOf(fin as SimEvent) && r.poids > 1)).toBe(true);
  });
});
