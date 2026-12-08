import { describe, expect, it } from "vitest";
import { artefactDuResume, artefactEnResume, artefactsANaitre, artefactsOf, histoireDArtefact } from "./artefacts";
import { toutesLesFigures, type MondeDesFigures } from "./figures";
import type { SimEvent } from "./sim/journal";
import { zResumeArtefact, type HistorySummary } from "../../schemas/blocks/historySummary";
import { simulateHistory } from "./simulate";
import { MONDE_ESSAI } from "./mondeEssai";

const monde: MondeDesFigures = {
  seed: 3,
  presentYear: 1000,
  sites: [
    { id: "b-1", name: "Hornver", cultureId: "c-1", mapSite: true },
    { id: "b-2", name: "Ostral", cultureId: "c-1", mapSite: true },
  ],
  states: [
    { id: "s-1", cultureId: "c-1", capitals: [[0, "b-1"]], onMap: true },
    { id: "s-2", cultureId: "c-1", capitals: [[0, "b-2"]], onMap: true },
  ],
  lineages: { houses: [], rulers: [], events: [] },
};
const victoire: SimEvent = { kind: "war_end", year: 600, warYear: 595, attackers: ["s-1"], defenders: ["s-2"], winner: "attackers", siteIds: ["b-2"], tribute: false, vassal: false, importance: 7 };
const fleau: SimEvent = { kind: "epidemic", year: 400, endYear: 404, originSiteId: "b-1", siteIds: ["b-1"], siteCount: 3, deaths: 9000, importance: 8 };
const royaume = { id: "x-1", name: "Royaume d'Ancien", endYear: 300, capitals: [{ year: 100, siteId: "h-1" }, { year: 250, siteId: "h-2" }], peakSiteIds: ["h-1", "h-2"] };

describe("artefactsOf (V3.2-199)", () => {
  const figures = toutesLesFigures([victoire, fleau], monde);
  const artefacts = artefactsOf(figures, [royaume, { ...royaume, id: "x-vivant", endYear: null }]);

  it("une épée pour le général d'une victoire, une relique pour le héros d'un fléau, une couronne pour un royaume disparu", () => {
    expect(artefacts.map((a) => a.genre).sort()).toEqual(["couronne", "epee", "relique"]);
    const general = figures.find((f) => f.role === "general")!;
    expect(artefacts.find((a) => a.genre === "epee")).toMatchObject({ name: `Épée de ${general.name}`, figureId: general.id, siteId: general.siteId });
    expect(artefacts.find((a) => a.genre === "couronne")).toMatchObject({ name: "Couronne du Royaume d'Ancien", siteId: "h-2", year: 300 });
  });

  it("le tuple compact se relit à l'identique, et un artefact naît avec son lieu, une seule fois", () => {
    for (const a of artefacts) expect(artefactDuResume(zResumeArtefact.parse(artefactEnResume(a)))).toEqual(a);
    const resume = { artefacts: artefacts.map(artefactEnResume) } as HistorySummary;
    expect(artefactsANaitre(resume, ["h-2"], new Set()).map((a) => a.genre)).toEqual(["couronne"]);
    expect(artefactsANaitre(resume, ["h-2"], new Set(["artefact:couronne:x-1"]))).toEqual([]);
    expect(histoireDArtefact(artefacts.find((a) => a.genre === "couronne")!, "Vieille-Tour", null)[1]!.text).toBe("Dernier lieu connu : Vieille-Tour.");
  });

  it("la chronique garde ses artefacts dans le résumé", () => {
    const c = simulateHistory(MONDE_ESSAI, { years: 600 });
    expect(c.summary?.artefacts?.length).toBe(c.artefacts?.length);
  });
});
