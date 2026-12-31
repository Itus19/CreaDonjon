import { describe, expect, it } from "vitest";
import { MORES_AXES, NB_AXES } from "../../moeurs";
import type { PolitiqueDesLangues } from "../../parlers";
import { POLITIQUES_DES_LANGUES } from "../../parlers";
import { NB_NOUVELLES_VALEURS, NOUVELLES_VALEURS } from "../../valeurs";
import type { AbstractWorld } from "../../world";
import { MONDE_ESSAI } from "../mondeEssai";
import type { HistoryEvent } from "../simulate";
import { chronicleToTimelineEntries } from "../timeline";
import { languesInitiales, stepLangues, travailLangues, type LanguesSim } from "./langues";
import { runSimulation } from "./pas";
import { envieDUneLangue, noyauFidele, politiqueSelon } from "./politiqueDesLangues";
import { capitaleDe } from "./religions";

/** V4-425 — ce qu'un État fait des langues de ses gens, la résistance, et le rayonnement. */

const world: AbstractWorld = { ...MONDE_ESSAI, langues: "peoples" };
const DUR = { poigne: 0.9, openness: -0.4, law: 0.5, concord: 0, exception: 0, autres: 0.3 } as const;
const DOUX = { poigne: 0.2, openness: 0.6, law: 0, concord: 0.3, exception: 0, autres: 0.3 } as const;

/**
 * Berton, que tient la Granie, parle vrien ; la cour parle granois. On règle les
 * valeurs de la capitale pour obtenir une politique, et rien d'autre ne pèse.
 */
function banc(politique: PolitiqueDesLangues, chezEux: { ancestors?: number; kinship?: number } = {}) {
  const { state, monde } = runSimulation(world, { years: 100 });
  const l = (state.langues = languesInitiales(world, monde, state));
  const t = travailLangues(world, monde);
  const i = monde.siteIds.indexOf("v-berton");
  const e = state.politique.maitre[i]!;
  const capitale = capitaleDe(state, t, e);
  const [granois, vrien] = [monde.peupleIds.indexOf("c-grane"), monde.peupleIds.indexOf("c-vrie")];
  delete state.religions;
  state.reponses = undefined;
  state.sites.forEach((_, j) => (state.population.fondeeEn[j] = 0));
  const m = state.moeurs!;
  m.villes.fill(0);
  m.valeurs!.fill(0);
  const regler = (p: PolitiqueDesLangues) => {
    const [liberte, ouverture, loi] = { recognized: [0.8, 0.8, 0], tolerated: [0.2, 0, 0], official: [-0.4, 0, 0.2], forbidden: [-1, -0.6, 0.8] }[p];
    state.states[e]!.stabilite = 0.6;
    m.villes[capitale * NB_AXES + MORES_AXES.indexOf("freedom")] = liberte!;
    m.villes[capitale * NB_AXES + MORES_AXES.indexOf("openness")] = ouverture!;
    m.valeurs![capitale * NB_NOUVELLES_VALEURS + NOUVELLES_VALEURS.indexOf("law")] = loi!;
  };
  regler(politique);
  for (const v of ["ancestors", "kinship"] as const) m.valeurs![i * NB_NOUVELLES_VALEURS + NOUVELLES_VALEURS.indexOf(v)] = chezEux[v] ?? 0;
  l.parle[capitale] = [[granois, 1]];
  l.parle[i] = [[vrien, 1]];
  const p = state.population;
  l.peuples = l.peuples.map((_, j) => monde.peupleIds.flatMap((__, k): [number, number][] => (p.parts[j * p.nbParts + k]! >= 0.01 ? [[k, p.parts[j * p.nbParts + k]!]] : [])));
  const demi = monde.debutLiens[monde.siteIds.length]!;
  const eco = { debut: monde.debutLiens, volume: new Float64Array(demi), ouvertureLien: new Float64Array(demi).fill(1) };
  const dits: HistoryEvent[] = [];
  let annee = 340;
  const pas = (n: number) => {
    for (let k = 0; k < n; k++, annee += 20) stepLangues(state, annee, monde, eco, t, (x) => void dits.push(x));
  };
  return { state, monde, l, i, e, capitale, granois, vrien, eco, pas, dits, regler };
}
const partDe = (l: LanguesSim, i: number, langue: number) => l.parle[i]!.find((x) => x[0] === langue)?.[1] ?? 0;

describe("ce qu'un État fait des langues de ses gens", () => {
  it("de la reconnaissance à l'interdit, selon sa poigne, son ouverture et son goût de la loi", () => {
    const rang = (x: Parameters<typeof envieDUneLangue>[0]) => POLITIQUES_DES_LANGUES[politiqueSelon(envieDUneLangue(x), 1)];
    expect(rang(DOUX)).toBe("recognized");
    expect(rang({ poigne: 0.5, openness: 0, law: 0, concord: 0, exception: 0, autres: 0.3 })).toBe("tolerated");
    expect(rang({ ...DUR, openness: 0.1, law: 0 })).toBe("official");
    expect(rang(DUR)).toBe("forbidden");
  });
  it("on n'impose pas sa langue à plus nombreux que les siens, à moins de les tenir", () => {
    const envie = (poigne: number, autres: number) => envieDUneLangue({ poigne, openness: 0, law: 0, concord: 0, exception: 0, autres });
    expect(envie(0.5, 0.9)).toBeLessThan(envie(0.5, 0.3));
    expect(envie(1, 0.9)).toBe(envie(1, 0.3));
  });
  it("une politique tient quand l'envie frémit autour d'un seuil", () => {
    expect([politiqueSelon(0.62, 1), politiqueSelon(0.62, 2), politiqueSelon(0.7, 1), politiqueSelon(0.5, 2)]).toEqual([1, 2, 2, 1]);
  });
  it("le journal dit la loi une fois, et la frise la raconte", () => {
    const b = banc("official");
    b.pas(3);
    const lois = b.dits.filter((x) => x.kind === "language_law" && x.stateId === b.state.states[b.e]!.id);
    expect(lois).toEqual([expect.objectContaining({ policy: "official", language: expect.objectContaining({ key: "c-grane" }) })]);
    const [ligne] = chronicleToTimelineEntries({ startYear: 0, presentYear: 354, events: [{ ...lois[0]!, importance: 1 }] } as never, world);
    expect(ligne!.title).toMatch(/se donne une langue officielle$/);
  });
});

describe("la langue d'une ville conquise", () => {
  const apres = (p: PolitiqueDesLangues, siecles: number) => {
    const b = banc(p);
    b.pas(siecles * 5);
    return partDe(b.l, b.i, b.granois);
  };
  it("reconnue, elle ne bouge pas ; plus la loi est dure, plus celle de la cour gagne", () => {
    const [reconnue, toleree, officielle, interdite] = (["recognized", "tolerated", "official", "forbidden"] as const).map((p) => apres(p, 4)) as [number, number, number, number];
    expect(reconnue).toBe(0);
    expect(toleree).toBe(0);
    // La loi seule fait une élite qui parle la langue de la cour, sans prendre la ville.
    expect(officielle).toBeGreaterThan(0.05);
    expect(officielle).toBeLessThan(0.5);
    expect(interdite).toBeGreaterThan(officielle);
  });
  it("un conquérant prend la langue d'une ville qui rayonne plus que la sienne", () => {
    const b = banc("recognized");
    // La capitale commerce surtout avec Berton, dont la langue tient tout le négoce, la foi et l'école du monde.
    b.l.parle.forEach((_, j) => { if (j !== b.capitale) b.l.parle[j] = [[b.vrien, 1]]; });
    b.l.parle[b.capitale] = [[b.granois, 0.55], [b.vrien, 0.45]];
    b.eco.volume.fill(1);
    b.pas(25);
    expect(b.l.parle[b.capitale]![0]![0]).toBe(b.vrien);
  });
});

describe("la résistance", () => {
  const interdire = (chezEux: { ancestors?: number; kinship?: number }) => {
    const b = banc("forbidden", chezEux);
    // La cour l'emporte : un tiers de la ville est déjà des siens.
    b.l.parle[b.i] = [[b.vrien, 0.6], [b.granois, 0.4]];
    return b;
  };
  it("interdite, une langue se garde à la maison là où l'on tient aux ancêtres et à la famille, de moins en moins avec les générations", () => {
    expect(noyauFidele({ ancestors: 1, kinship: 1, openness: 0 }, 0)).toBeGreaterThan(noyauFidele({ ancestors: -1, kinship: -1, openness: 0 }, 0));
    expect(noyauFidele({ ancestors: 1, kinship: 1, openness: 0 }, 400)).toBe(0);
    const [fidele, oublieuse] = [interdire({ ancestors: 1, kinship: 1 }), interdire({ ancestors: -1, kinship: -1 })];
    for (const b of [fidele, oublieuse]) b.pas(15);
    expect(fidele.l.cachees!.some((c) => c[0] === fidele.i && c[1] === fidele.vrien && c[3] === null)).toBe(true);
    expect(partDe(fidele.l, fidele.i, fidele.vrien)).toBeGreaterThan(partDe(oublieuse.l, oublieuse.i, oublieuse.vrien) + 0.05);
  });
  it("quand la loi tombe, elle revient au grand jour et reprend du terrain", () => {
    const b = interdire({ ancestors: 1, kinship: 1 });
    b.pas(6);
    const basse = partDe(b.l, b.i, b.vrien);
    b.regler("recognized");
    b.pas(1);
    expect(b.dits.filter((x) => x.kind === "language_revived")).toContainEqual(expect.objectContaining({ siteId: "v-berton", language: expect.objectContaining({ key: "c-vrie" }), since: 340 }));
    b.pas(3);
    expect(partDe(b.l, b.i, b.vrien)).toBeGreaterThan(basse);
  });
});
