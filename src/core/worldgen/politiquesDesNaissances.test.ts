import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "./history/mondeEssai";
import { runSimulation } from "./history/sim/pas";
import { facteurDesPolitiques } from "./history/sim/politiquesDesNaissances";
import { effetDeLaLimite, effetDeLaPrime, partTenue } from "./politiquesDesNaissances";
import { CLES_DE_TRACES } from "./reponses";
import { ordreDesPostes, postesPayes } from "./depense";
import type { Groupe } from "./groupes";
import { interditsDe, demandeDeLInterdit, type VilleDeLEnvers } from "./envers";
import { VALEURS } from "./valeurs";

describe("les politiques de naissance (V4-387, §4.6 bis)", () => {
  it("la prime vaut × 1,10 dix ans, puis × 1,03 ; la limite, ce que vaut la main qui la tient", () => {
    expect([0, 9, 10, 80].map(effetDeLaPrime)).toEqual([1.1, 1.1, 1.03, 1.03]);
    expect([-1, -0.5, 0, 0.5, 1].map(effetDeLaLimite)).toEqual([1, 1, 0.875, 0.75, 0.75]);
    expect(partTenue(0)).toBe(0.5);
  });

  const { state } = runSimulation({ ...MONDE_ESSAI, parente: "alive" }, { years: 60 });
  const i = state.sites.findIndex((s) => s.founded);
  const avec = (cle: "birth_reward" | "birth_law", force: number, depuis: number) => ({ ...state, reponses: { ...state.reponses!, traces: state.reponses!.traces.map((t, k) => (k === i ? [[CLES_DE_TRACES.indexOf(cle), force, depuis, 0, 0] as [number, number, number, number, 0]] : t)) } });

  it("l'effet nouveau remplace celui d'avant : la croissance lue en entier est celle de la spécification", () => {
    expect(1.25 * facteurDesPolitiques(avec("birth_reward", 1, 100), i, 105)).toBeCloseTo(1.1, 9);
    expect(1.25 * facteurDesPolitiques(avec("birth_reward", 1, 100), i, 110)).toBeCloseTo(1.03, 9);
    const limite = 0.75 * facteurDesPolitiques(avec("birth_law", 1, 100), i, 110);
    expect(limite).toBeGreaterThanOrEqual(0.75);
    expect(limite).toBeLessThanOrEqual(1);
  });

  it("là où la parenté est restée simple, rien ne change", () => {
    const { foyers: _sans, ...simple } = avec("birth_reward", 1, 100);
    void _sans;
    expect(facteurDesPolitiques(simple as typeof state, i, 105)).toBe(1);
  });

  it("la garde des enfants se réclame, là seulement où la parenté vit", () => {
    const g: Groupe[] = [{ genre: "class", cle: "workers", part: 0.7, rang: 0.4, organisation: 0.5, secret: false } as unknown as Groupe];
    const regime = { voice: "adults", popular_vote: "regular" } as never;
    const m = { regime, epidemie: false, rente: false, entretient: new Set<never>() };
    expect(ordreDesPostes(g, m)).not.toContain("childcare");
    expect(ordreDesPostes(g, { ...m, foyers: true })).toContain("childcare");
    expect(postesPayes(3, 0.3, 0, 0)).toBe(3);
  });

  it("une limite cache des enfants, d'autant plus que la famille compte", () => {
    const v = (kinship: number, foyers: boolean) => ({ valeurs: VALEURS.map((k) => (k === "kinship" ? kinship : 0)), denrees: [], commerces: null, usages: null, fois: [], punies: [], magiePunie: false, unionsPunies: false, traces: new Map([["birth_law", 5]]), servitude: null, asservis: 0, regime: null, emprise: 0, groupes: [], ...(foyers ? { foyers } : {}) }) as unknown as VilleDeLEnvers;
    const cles = (x: VilleDeLEnvers) => interditsDe(x).map((y) => `${y.genre}:${y.cle}`);
    expect(cles(v(0, false))).not.toContain("custom:extra_child");
    expect(cles(v(0, true))).toContain("custom:extra_child");
    const d = (k: number) => demandeDeLInterdit(v(k, true), { genre: "custom", cle: "extra_child" });
    expect(d(0.8)).toBeGreaterThan(d(-0.8));
  });
});
