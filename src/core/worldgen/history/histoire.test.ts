import { describe, expect, it } from "vitest";
import { blocHistoire, histoireDe, LIGNES_MAX } from "./histoire";
import { simulateHistory } from "./simulate";
import { chronicleToTimelineEntries } from "./timeline";
import { MONDE_ESSAI } from "./mondeEssai";
import { zTextBlockData } from "../../schemas/blocks/text";
import type { HistorySummary } from "../../schemas/blocks/historySummary";
import { worldToExport } from "../toWorldExport";

const resume: HistorySummary = {
  __v: 1,
  startYear: 0,
  presentYear: 1000,
  climate: { globalAnomalyC: 0, centuryTrendC: 0 },
  towns: [["v-ostral", 100, [[100, "s-grania"], [400, "s-keld"], [800, "x-arve"]], 4200, 650, null, null, [300, 0, 500, 1], []]],
  states: [
    ["s-grania", "Grania", null, null, null, [[0, "v-hornver"]], [380, 6], []],
    ["x-arve", "Royaume d'Arve", 780, 950, "effondrement", [[780, "v-ostral"], [900, "v-hornver"]], [820, 3], ["v-ostral"]],
  ],
  ruins: [],
  grudges: [],
};

describe("histoireDe (V3.2-194)", () => {
  it("une ville prise deux fois liste ses trois maîtres, dans l'ordre", () => {
    const lignes = histoireDe({ kind: "ville", siteId: "v-ostral" }, resume, [], MONDE_ESSAI);
    expect(lignes.map((l) => l.year)).toEqual([...lignes.map((l) => l.year)].sort((a, b) => a - b));
    const maitres = lignes.filter((l) => /^(Fondation|Passe à)/.test(l.text)).map((l) => l.text);
    expect(maitres).toEqual(["Fondation, sous Grania.", "Passe à s-keld.", "Passe à Royaume d'Arve."]);
    expect(lignes.some((l) => l.text === "Épidémie." && l.year === 300)).toBe(true);
    expect(lignes.some((l) => l.text === "Famine." && l.year === 500)).toBe(true);
  });

  it("dit qu'un berceau est plus vieux que la chronique (V5-81)", () => {
    const monde = { ...MONDE_ESSAI, cultures: [{ id: "c-osk", name: "Oskar", cradleSiteId: "v-ostral" }] };
    expect(histoireDe({ kind: "ville", siteId: "v-ostral" }, resume, [], monde)[0]).toEqual({ year: 100, text: "Déjà là avant la mémoire : berceau du peuple Oskar, sous Grania." });
  });

  it("préfère le titre de la frise quand elle raconte le même changement", () => {
    const frise = [{ id: "history:town_taken:400:v-ostral", date: { year: 400, month: null, day: null, precision: "year" as const, end: null, label: null }, kind: "town_taken" as const, title: "Siège d'Ostral, prise de Keld", summary: "", visibility: { level: "gm" as const, scopeId: null }, scope: "notable" as const }];
    const lignes = histoireDe({ kind: "ville", siteId: "v-ostral" }, resume, frise, MONDE_ESSAI);
    expect(lignes.filter((l) => l.year === 400).map((l) => l.text)).toEqual(["Siège d'Ostral, prise de Keld"]);
  });

  it("raconte un royaume disparu : naissance, capitales, étendue, chute", () => {
    const lignes = histoireDe({ kind: "etat", stateId: "x-arve" }, resume, [], MONDE_ESSAI).map((l) => `${l.year} ${l.text}`);
    expect(lignes[0]).toMatch(/^780 Naissance, capitale /);
    expect(lignes).toContain("820 Plus grande étendue : 3 villes.");
    expect(lignes.at(-1)).toBe("950 Chute : le royaume se défait.");
  });

  it("écrit un bloc texte valide dont chaque paragraphe est réservé au MJ", () => {
    const bloc = blocHistoire(histoireDe({ kind: "ville", siteId: "v-ostral" }, resume, [], MONDE_ESSAI));
    expect(() => zTextBlockData.parse(bloc)).not.toThrow();
    expect(bloc.segments.length).toBeGreaterThan(0);
    for (const s of bloc.segments) expect(s.visibility.level).toBe("gm");
  });

  it("sur une histoire simulée, chaque page notable et chaque État reçoit sa section, bornée", () => {
    const c = simulateHistory(MONDE_ESSAI, { years: 2_000 });
    const frise = chronicleToTimelineEntries(c, MONDE_ESSAI);
    for (const s of MONDE_ESSAI.states) expect(histoireDe({ kind: "etat", stateId: s.id }, c.summary!, frise, MONDE_ESSAI).length).toBeLessThanOrEqual(LIGNES_MAX);
    const exp = worldToExport(MONDE_ESSAI, { name: "Essai", chronicle: c });
    const histoires = exp.blocks.filter((b) => b.blockType === "text" && (b.display as { label?: string }).label === "Histoire");
    expect(histoires.length).toBeGreaterThan(0);
    for (const b of histoires) expect(b.visibilityLevel).toBe("gm");
  });
});
