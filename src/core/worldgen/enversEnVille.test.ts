import { describe, expect, it } from "vitest";
import { zSettlementBlockData } from "../schemas/blocks/settlement";
import { cleDeLInterdit, enversDe, interditsDe, refugesDe } from "./envers";
import { loisDeLaPage, villeDeLEnversDeLaPage } from "./enversEnVille";
import { cleDeLoi } from "./lois";
import type { CleDeTrace } from "./reponses";
import { NB_NOUVELLES_VALEURS, NOUVELLES_VALEURS, type NouvelleValeur } from "./valeurs";

const page = (p: { seed?: number; mores?: number[]; intimates?: number[]; values?: Partial<Record<NouvelleValeur, number>>; traces?: [CleDeTrace, number][]; present?: object; reste?: object } = {}) =>
  zSettlementBlockData.parse({
    __v: 1,
    seed: p.seed ?? 7,
    population: 5_000,
    zone: "bourg",
    wealth: "correcte",
    biome: "temperate_deciduous_forest",
    history_present: {
      stability: 0.6, famine: null, epidemic: null, war: null, refugees: 0,
      mores: p.mores ?? [0, 0, 0, 0, 0, 0],
      intimates: p.intimates ?? [0, 0, 0, 0],
      values: p.values ? NOUVELLES_VALEURS.map((v) => p.values![v] ?? 0) : new Array(NB_NOUVELLES_VALEURS).fill(0),
      traces: (p.traces ?? []).map(([key, since]) => ({ key, since, crisis: "revolt", borrowed: false })),
      ...p.present,
    },
    ...p.reste,
  });

/** Fermée, pieuse, aux ordres : elle interdit beaucoup. */
const DURE = page({
  mores: [-8, -9, -5, 8, 2, 3],
  intimates: [-6, -6, -7, -6],
  traces: [["inquisition", 995], ["magic_ban", 900], ["persecution", 998]],
  present: {
    vice: { users: 0.1, weight: 0.05, laws: [4, 4, 4, 2] },
    edicts: [{ policy: "ban", family: "drink", since: 996 }],
    faiths: [{ id: "a", name: "La Flamme", family: null, share: 8, status: "first", ways: [] }, { id: "b", name: "Les Veilleurs", family: "La Flamme", share: 2, status: "hidden", ways: [] }],
    society: { classes: [8, 80, 5, 4, 3], institutions: [{ key: "temple_order", force: 8, since: 700, origin: "crisis" }] },
  },
  reste: { peoples: [{ key: "nord", share: 80 }, { key: "sud", share: 20 }], townFeatures: { port: true } },
});

describe("la page d'une ville, lue comme une ville à interdits — V4-336", () => {
  it("une ville dure en a de presque tous les genres, avec l'âge que la page connaît", () => {
    const v = villeDeLEnversDeLaPage(DURE, { an: 1_000 });
    const l = interditsDe(v);
    const cles = l.map(cleDeLInterdit);
    for (const c of ["goods:drink", "substance:drugs", "vice:gambling", "vice:brothels", "current:b", "magic:practice", "love:same_gender", "people:sud", "flight:sentence"]) expect(cles, c).toContain(c);
    // Une drogue n'est qu'une substance, jamais aussi une denrée interdite.
    expect(cles).not.toContain("goods:drugs");
    expect(l.find((i) => i.genre === "goods")!.ans).toBe(4);
    expect(l.find((i) => i.genre === "magic")!.ans).toBe(100);
    expect(interditsDe(villeDeLEnversDeLaPage(DURE)).every((i) => i.ans === null)).toBe(true);
    expect(refugesDe(v, l[0]!).map((r) => r.genre)).toEqual(["sanctuary", "ship"]);
  });

  it("le courant persécuté garde ses gens : ce qui ne se montre plus se tait", () => {
    const v = villeDeLEnversDeLaPage(DURE);
    const e = enversDe(v, interditsDe(v).find((i) => i.genre === "current")!);
    expect(e.demande).toBe(0.2);
    expect(e.reste + e.tu).toBeCloseTo(0.2);
    expect(e.soutien).toBeGreaterThan(0.2);
    expect(e.tenant).toBe("themselves");
  });

  it("une ville ordinaire n'interdit presque rien, et la page n'est jamais touchée", () => {
    for (let seed = 0; seed < 100; seed++) {
      const s = page({ seed, mores: [3, 5, 4, -3, 0, 0], intimates: [2, 2, 3, 3] });
      const avant = JSON.stringify(s);
      const genres = new Set(interditsDe(villeDeLEnversDeLaPage(s)).map((i) => i.genre));
      for (const g of ["goods", "substance", "vice", "faith", "love", "dissent", "people"] as const) expect(genres.has(g), `${seed} ${g}`).toBe(false);
      expect(JSON.stringify(s)).toBe(avant);
    }
  });

  it("une ville écrite à la main, sans histoire, se lit aussi", () => {
    const s = zSettlementBlockData.parse({ __v: 1, seed: 3, population: 300, zone: "bourg", wealth: "modeste", biome: "tundra" });
    expect(interditsDe(villeDeLEnversDeLaPage(s)).map((i) => i.genre)).toContain("flight");
  });

  it("nomme ses lois comme le catalogue, sans compter deux fois les drogues", () => {
    expect(loisDeLaPage(DURE).map(cleDeLoi)).toEqual(["edict:ban:drink", "trace:inquisition", "trace:magic_ban", "trace:persecution", "vice:drugs:banned", "vice:gambling:banned", "vice:brothels:banned", "vice:pits:regulated"]);
  });

  it("une contestation en cours dit jusqu'où la colère est montée", () => {
    const axes = [0, 0, 1, 0, 0, 0, 0, 4];
    const calme = page({ traces: [["hidden_resistance", 900]], present: { politics: { axes } } });
    const monte = page({ traces: [["hidden_resistance", 900]], present: { politics: { axes, contests: [{ group: "class:workers", name: null, law: "trace:strong_rule", degree: 5, since: 990 }] } } });
    const demande = (s: typeof calme) => {
      const v = villeDeLEnversDeLaPage(s);
      return enversDe(v, interditsDe(v).find((i) => i.genre === "dissent")!).demande;
    };
    expect(demande(calme)).toBeCloseTo(0.4);
    expect(demande(monte)).toBeCloseTo(6 / 7);
  });
});
