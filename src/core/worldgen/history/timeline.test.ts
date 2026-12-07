import { describe, expect, it } from "vitest";
import { chronicleToTimelineEntries, houseNameOfTitle, houseTitle } from "./timeline";
import { simulateHistory, type Chronicle } from "./simulate";
import { MONDE_ESSAI } from "./mondeEssai";
import { zTimelineEntry } from "../../schemas/blocks/timeline";

/** La couche 1 seule : pour lire ses titres sans les maisons (V3.2-146). */
const SANS_LIGNEES = { houses: [], rulers: [], events: [] };

describe("chronicleToTimelineEntries", () => {
  const chronicle = simulateHistory(MONDE_ESSAI, { years: 300 });
  const entries = chronicleToTimelineEntries(chronicle, MONDE_ESSAI);

  it("rend une entrée de frise valide par événement, par maison et par drame de lignée (V3.2-146)", () => {
    expect(entries).toHaveLength(chronicle.events.length + chronicle.lineages.houses.length + chronicle.lineages.events.length);
    for (const e of entries) expect(() => zTimelineEntry.parse(e)).not.toThrow();
  });

  it("donne des identifiants stables et distincts", () => {
    expect(new Set(entries.map((e) => e.id)).size).toBe(entries.length);
    expect(chronicleToTimelineEntries(chronicle, MONDE_ESSAI).map((e) => e.id)).toEqual(entries.map((e) => e.id));
  });

  it("garde l'histoire générée pour le MJ : elle se découvre, elle ne s'affiche pas d'office", () => {
    for (const e of entries) expect(e.visibility).toEqual({ level: "gm", scopeId: null });
  });

  it("titre la fondation d'une capitale avec son État, en portée majeure", () => {
    const hornver = entries.find((e) => e.id === "history:founding:v-hornver");
    expect(hornver).toMatchObject({ kind: "founding", title: "Fondation de Hornver, capitale de Grania", scope: "major" });
  });

  it("met la fondation d'un bourg en détail et celle d'une ville en notable", () => {
    expect(entries.find((e) => e.id === "history:founding:v-pellemont")?.scope).toBe("detail");
    expect(entries.find((e) => e.id === "history:founding:v-berton")?.scope).toBe("notable");
  });

  it("date une guerre sur sa durée et garde son nom imposé", () => {
    const guerre = entries.find((e) => e.title === "Guerre de la Frontière");
    expect(guerre).toMatchObject({ kind: "war", scope: "major" });
    expect(guerre?.date).toMatchObject({ year: 349, precision: "year", end: { year: 351, month: null, day: null } });
  });

  it("nomme une guerre inventée par ses camps", () => {
    const inventee = chronicleToTimelineEntries(
      { ...chronicle, lineages: SANS_LIGNEES, events: [{ kind: "war", year: 120, endYear: 124, attackers: ["s-grania"], defenders: ["s-vriia"], name: null, imposed: false }] },
      MONDE_ESSAI
    );
    expect(inventee[0].title).toBe("Guerre entre Grania et Vriia");
  });

  it("écrit la fin d'un règne sans genre, avec l'ordinal français", () => {
    const fin = chronicleToTimelineEntries(
      {
        ...chronicle,
        lineages: SANS_LIGNEES,
        events: [
          { kind: "ruler_death", year: 100, stateId: "s-grania", rulerOrdinal: 1 },
          { kind: "ruler_death", year: 130, stateId: "s-grania", rulerOrdinal: 2 },
        ],
      },
      MONDE_ESSAI
    );
    expect(fin.map((e) => e.title)).toEqual(["Fin du 1er règne de Grania", "Fin du 2e règne de Grania"]);
    expect(fin[0]).toMatchObject({ kind: "death", scope: "notable" });
  });
});

describe("V3.2-193 — les genres de l'histoire simulée", () => {
  const sans = { houses: [], rulers: [], events: [] };
  const genre = (event: Chronicle["events"][number]) =>
    chronicleToTimelineEntries({ ...simulateHistory(MONDE_ESSAI, { years: 50 }), events: [event], lineages: sans }, MONDE_ESSAI)[0].kind;

  it("range chaque événement simulé dans son genre de frise", () => {
    expect(genre({ kind: "climate_era", year: 10, endYear: 60, tone: "froid" })).toBe("climate");
    expect(genre({ kind: "famine", year: 10, endYear: 12, regionId: "r", siteIds: [], severity: 0.5 })).toBe("famine");
    expect(genre({ kind: "epidemic", year: 10, endYear: 12, originSiteId: "v-ostral", siteIds: [], siteCount: 1, deaths: 10 })).toBe("epidemic");
    expect(genre({ kind: "exodus", year: 10, regionId: "r", reason: "famine", people: 100, toSiteIds: [] })).toBe("migration");
    expect(genre({ kind: "economic_era", year: 10, endYear: 40, stateId: "s", tone: "crise" })).toBe("economy");
    expect(genre({ kind: "uprising", year: 10, fromStateId: "a", toStateId: "b", siteIds: ["v-ostral"] })).toBe("revolt");
    expect(genre({ kind: "independence", year: 10, siteId: "v-ostral", fromStateId: "a" })).toBe("secession");
    expect(genre({ kind: "state_birth", year: 10, stateId: "n", capitalSiteId: "v-ostral", fromStateId: "a" })).toBe("secession");
    expect(genre({ kind: "state_fall", year: 10, stateId: "a", reason: "conquete" })).toBe("fall");
    expect(genre({ kind: "town_taken", year: 10, siteId: "v-ostral", fromStateId: "a", toStateId: "b" })).toBe("town_taken");
    expect(genre({ kind: "ruin", year: 10, siteId: "v-ostral", stateId: null, reason: "famine", foundedYear: 1 })).toBe("ruin");
    expect(genre({ kind: "treaty", year: 10, fromStateId: "a", toStateId: "b", siteIds: [], motive: "paix" })).toBe("treaty");
  });
});

describe("V3.2-146 — les lignées dans la frise", () => {
  it("nomme le souverain d'une fin de règne, et relit le nom d'une maison dans son titre", () => {
    const chronicle = simulateHistory(MONDE_ESSAI, { years: 300 });
    const entries = chronicleToTimelineEntries(chronicle, MONDE_ESSAI);
    const death = entries.find((e) => e.id.startsWith("history:ruler_death:"))!;
    expect(death.title).toMatch(/règne de .+ : \S+ \S+/);
    const house = chronicle.lineages.houses[0]!;
    expect(houseNameOfTitle(houseTitle(house.name))).toBe(house.name);
    expect(entries.some((e) => e.id === `history:house:${house.id}:${house.stateId}`)).toBe(true);
  });
});
