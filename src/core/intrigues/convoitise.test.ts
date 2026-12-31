import { describe, expect, it } from "vitest";
import type { HistorySummary } from "../schemas/blocks/historySummary";
import { artefactDuResume } from "../worldgen/history/artefacts";
import { MONDE_ESSAI } from "../worldgen/history/mondeEssai";
import { natureDe, pretendantsDe } from "../worldgen/history/natureDesArtefacts";
import { simulateHistory } from "../worldgen/history/simulate";
import { catchUpCity } from "./catchUp";
import { ceQuIlAFait } from "./approche";
import { artefactsPortes, tortsDeLaConvoitise, tortsDesObjetsNommes } from "./convoitise";
import { notablesOfCity } from "./notables";
import { DEFAULT_WRONGS_BLOCK_DATA, zWrong } from "./wrongs";

const world = MONDE_ESSAI;
const resume = simulateHistory(world, { years: 1_500 }).summary! as HistorySummary;
const tous = resume.artefacts!.map(artefactDuResume).map((a) => ({ a, n: natureDe(a, world.seed, resume) }));
const cityId = "page-ville";

/** Un artefact renommé et une ville où l'on en veut. */
const renomme = tous.find((x) => x.n.renommee >= 2)!;
const oublie = tous.find((x) => x.n.renommee < 2)!;
const ville = (id: string) => pretendantsDe(tous.find((x) => x.a.id === id)!.a, tous.find((x) => x.a.id === id)!.n, world, resume)[0]!.siteIds[0]!;
const entree = (artefact: string, siteId: string) => ({
  portes: [artefact], world, resume, siteId, cityId, week: 12, playerId: "pj", bloc: DEFAULT_WRONGS_BLOCK_DATA,
  gens: notablesOfCity(world.sites.find((s) => s.id === siteId)!.settlement, cityId).people,
});

describe("la convoitise (V4-51)", () => {
  it("on ne remarque que ce qui se porte au vu de tous", () => {
    const ligne = { id: "1", qty: 1, label: "Couronne", artefact: { id: "artefact:x", name: "X" } };
    expect(artefactsPortes({ items: [ligne, { id: "2", qty: 1, label: "Corde" }] })).toEqual(["artefact:x"]);
    expect(artefactsPortes({ items: [{ ...ligne, concealed: true }, { ...ligne, qty: 0 }] })).toEqual([]);
  });

  it("là où l'on réclame l'objet, un tort naît contre le personnage, une seule fois", () => {
    const e = entree(renomme.a.id, ville(renomme.a.id));
    const torts = tortsDeLaConvoitise(e);
    expect(torts.length).toBeGreaterThan(0);
    for (const t of torts) {
      expect(zWrong.parse(t)).toEqual(t);
      expect(t).toMatchObject({ kind: "dispossession", authorId: "pj", knownBy: [t.victimId], siteId: cityId });
    }
    expect(new Set(torts.map((t) => t.id)).size).toBe(torts.length);
    expect(tortsDeLaConvoitise({ ...e, week: 30, bloc: { __v: 1, live: torts, past: [] } })).toEqual([]);
    expect(ceQuIlAFait("dispossession", "Aude")).toBe("ce qui revenait à Aude");
  });

  it("un objet dont personne ne parle, même puissant, ne fait rien naître ; ni un autre pays", () => {
    for (const s of world.sites) expect(tortsDeLaConvoitise(entree(oublie.a.id, s.id))).toEqual([]);
    const siens = new Set(pretendantsDe(renomme.a, renomme.n, world, resume).flatMap((x) => x.siteIds));
    for (const s of world.sites.filter((x) => !siens.has(x.id))) expect(tortsDeLaConvoitise(entree(renomme.a.id, s.id))).toEqual([]);
  });

  it("le tort entre dans la mémoire de la ville et peut faire naître une suite qui vise le personnage", () => {
    const e = entree(renomme.a.id, ville(renomme.a.id));
    const { people, relations } = notablesOfCity(world.sites.find((s) => s.id === e.siteId)!.settlement, cityId);
    const suites = Array.from({ length: 30 }, (_, gameSeed) => {
      const torts = tortsDeLaConvoitise(e);
      const out = catchUpCity({
        pool: { siteId: cityId, people: [...people, { id: "pj", siteId: cityId, motive: null, archetype: null, poles: {}, isPlayer: true }], relations, regime: {} },
        crimes: torts, population: 5_000, intrigues: [], density: "ordinary", destiny: "anonymous", themesDurs: false, gameSeed, lastWeek: 11, toWeek: 24, wrongs: DEFAULT_WRONGS_BLOCK_DATA,
      } as unknown as Parameters<typeof catchUpCity>[0]);
      expect([...out.wrongs.live, ...out.wrongs.past].some((t) => t.cause.id === torts[0]!.cause.id)).toBe(true);
      return out.changed.filter((c) => c.state.wrongId === torts[0]!.id).length;
    });
    expect(suites.some((n) => n > 0)).toBe(true);
  });
});

describe("un objet nommé qui a survécu à qui le portait (V4-410)", () => {
  const gens = world.sites.map((s) => notablesOfCity(s.settlement, cityId).people).find((g) => g.some((x) => x.archetype === "marchand_etabli"))!;
  const p = { objets: [{ id: "made:7", faits: 2 }], cityId, week: 4, playerId: "pj", gens, bloc: DEFAULT_WRONGS_BLOCK_DATA, pris: [] };
  it("une personne qui collectionne le veut, une seule fois ; un objet sans histoire ne se remarque pas", () => {
    const torts = tortsDesObjetsNommes(p);
    expect(torts).toHaveLength(1);
    expect(zWrong.parse(torts[0])).toEqual(torts[0]);
    expect(tortsDesObjetsNommes({ ...p, week: 9, bloc: { __v: 1, live: torts, past: [] } })).toEqual([]);
    expect(tortsDesObjetsNommes({ ...p, objets: [{ id: "made:7", faits: 1 }] })).toEqual([]);
  });
});
