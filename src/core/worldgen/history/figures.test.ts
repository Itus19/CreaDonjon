import { describe, expect, it } from "vitest";
import { figuresOf, toutesLesFigures, type MondeDesFigures } from "./figures";
import type { SimEvent } from "./sim/journal";

const monde: MondeDesFigures = {
  seed: 42,
  presentYear: 1000,
  sites: [
    { id: "b-1", name: "Hornver", cultureId: "c-1", regionId: "r-1", mapSite: true, notable: true },
    { id: "b-2", name: "Ostral", cultureId: "c-1", regionId: "r-1", mapSite: true },
    { id: "b-3", name: "Kelmarch", cultureId: "c-2", regionId: "r-2", mapSite: true },
    { id: "b-4", name: "Dunmere", cultureId: "c-2", regionId: "r-2", mapSite: true },
    { id: "h-9", name: "Valdrin", cultureId: "c-2", regionId: "r-2", nearestMapSiteId: "b-4", mapSite: false },
  ],
  states: [
    { id: "s-1", cultureId: "c-1", capitals: [[100, "b-1"]], onMap: true },
    { id: "s-2", cultureId: "c-2", capitals: [[100, "b-3"], [850, "b-4"]], onMap: true },
    { id: "s-old", cultureId: "c-2", capitals: [[200, "h-9"]], onMap: false },
  ],
  lineages: { houses: [{ id: "orsel", name: "Orsel", stateId: "s-1", foundedYear: 100 }], rulers: [], events: [] },
};

const victoire = (year: number, warYear: number, imp = 7): SimEvent => ({
  kind: "war_end",
  year,
  warYear,
  attackers: ["s-2"],
  defenders: ["s-1"],
  winner: "attackers",
  siteIds: ["b-2"],
  tribute: false,
  vassal: false,
  importance: imp,
});

describe("toutesLesFigures (V3.2-200)", () => {
  it("une victoire nette a un général nommé, du peuple de son État", () => {
    const [g] = toutesLesFigures([victoire(800, 795)], monde);
    expect(g).toMatchObject({ role: "general", stateId: "s-2", cultureId: "c-2", events: ["war_end:800:s-2+s-1"] });
    expect(g!.name.length).toBeGreaterThan(3);
  });

  it("même journal, mêmes figures", () => {
    const journal = [victoire(800, 795), victoire(300, 290)];
    expect(toutesLesFigures(journal, monde)).toEqual(toutesLesFigures(journal, monde));
  });

  it("aucune figure ne naît après son premier événement ni ne meurt avant son dernier", () => {
    const journal: SimEvent[] = [];
    for (let y = 120; y < 990; y += 37) journal.push(victoire(y, y - 3, 5 + (y % 4)));
    for (const f of toutesLesFigures(journal, monde)) {
      const annees = f.events.map((id) => Number(id.split(":")[1]));
      expect(f.birthYear).toBeLessThan(Math.min(...annees));
      if (f.deathYear !== null) expect(f.deathYear).toBeGreaterThanOrEqual(Math.max(...annees));
    }
  });

  it("ajouter un événement d'un autre genre ne change pas les figures des événements inchangés", () => {
    const base = toutesLesFigures([victoire(800, 795)], monde);
    const plus = toutesLesFigures([victoire(800, 795), { kind: "exodus", year: 500, regionId: "r-2", reason: "famine", people: 9000, toSiteIds: ["b-3"], importance: 4 }], monde);
    expect(plus.find((f) => f.id === base[0]!.id)).toEqual(base[0]);
    expect(plus.find((f) => f.role === "guide")?.cultureId).toBe("c-2");
  });

  it("une figure vivante au présent est rattachée à une ville de la carte", () => {
    // Un fondateur hors carte, d'un État disparu : il vit près de sa ville, dans la ville de la carte la plus proche.
    const journal: SimEvent[] = [{ kind: "state_birth", year: 990, stateId: "s-old", capitalSiteId: "h-9", fromStateId: null, importance: 6 }];
    const [f] = toutesLesFigures(journal, monde);
    expect(f!.deathYear).toBeNull();
    expect(f!.siteId).toBe("b-4");
    // Un général d'un État de la carte vit dans sa capitale d'aujourd'hui.
    const [g] = toutesLesFigures([victoire(985, 980)], monde);
    expect(g!.deathYear).toBeNull();
    expect(g!.siteId).toBe("b-4");
    expect(1000 - g!.birthYear).toBeLessThanOrEqual(15 + 50);
  });

  it("le chef d'une sécession fonde une maison ; le fondateur d'un État porte la maison de ses souverains", () => {
    const journal: SimEvent[] = [
      { kind: "state_birth", year: 600, stateId: "s-old", capitalSiteId: "h-9", fromStateId: "s-2", importance: 6 },
      { kind: "founding", year: 100, siteId: "b-1", stateId: "s-1", isStateFounding: true, importance: 6 },
    ];
    const figures = toutesLesFigures(journal, monde);
    expect(figures.find((f) => f.role === "chef")?.houseName).toBeTruthy();
    expect(figures.find((f) => f.role === "fondateur")).toMatchObject({ houseId: "orsel" });
    expect(figures.find((f) => f.role === "fondateur")?.name).toMatch(/ Orsel$/);
  });

  it("un fléau mineur n'a pas de héros ; un grand en a un", () => {
    const fleau = (importance: number): SimEvent => ({ kind: "epidemic", year: 400, endYear: 403, originSiteId: "b-3", siteIds: ["b-3"], siteCount: 9, deaths: 20000, importance });
    expect(toutesLesFigures([fleau(3)], monde)).toHaveLength(0);
    expect(toutesLesFigures([fleau(8)], monde)[0]).toMatchObject({ role: "heros", cultureId: "c-2" });
  });
});

describe("figuresOf (le tamis)", () => {
  it("garde au plus une figure pour dix entrées, les plus marquantes", () => {
    const journal: SimEvent[] = [];
    for (let y = 120; y < 800; y += 29) journal.push(victoire(y, y - 2, 3 + (y % 7)));
    const toutes = toutesLesFigures(journal, monde);
    const gardees = figuresOf(journal, monde, 50);
    expect(gardees).toHaveLength(Math.min(5, toutes.length));
    const seuil = Math.min(...gardees.map((f) => f.importance));
    expect(toutes.filter((f) => f.importance > seuil).every((f) => gardees.some((g) => g.id === f.id))).toBe(true);
  });
});

describe("figureEnResume", () => {
  it("le tuple compact se relit à l'identique", async () => {
    const { figureEnResume } = await import("./figures");
    const { figureDuResume, zResumeFigure } = await import("../../schemas/blocks/historySummary");
    const [f] = toutesLesFigures([{ kind: "state_birth", year: 600, stateId: "s-old", capitalSiteId: "h-9", fromStateId: "s-2", importance: 6 }], monde);
    const tuple = zResumeFigure.parse(figureEnResume(f!));
    expect(figureDuResume(tuple)).toEqual(f);
  });
});

describe("la frise nomme les figures", () => {
  it("l'entrée d'une victoire nomme son général", async () => {
    const { chronicleToTimelineEntries } = await import("./timeline");
    const { toHistoryEvent } = await import("./sim/journal");
    const { MONDE_ESSAI } = await import("./mondeEssai");
    const evenement = victoire(800, 795);
    const figures = toutesLesFigures([evenement], monde);
    const entrees = chronicleToTimelineEntries(
      {
        startYear: 0,
        presentYear: 1000,
        events: [toHistoryEvent(evenement)],
        dropped: 0,
        lineages: { houses: [], rulers: [], events: [] },
        figures,
        climate: { globalAnomalyC: 0, centuryTrendC: 0 },
        wealth: {},
        pastStates: [],
      },
      MONDE_ESSAI,
    );
    expect(entrees[0]!.summary).toContain(`L'armée victorieuse suivait ${figures[0]!.name}.`);
  });
});
