import { describe, expect, it } from "vitest";
import { ARCHETYPE_DE_FIGURE, figuresANaitre, histoireDeFigure, infoboxDeFigure, traitsDeFigure } from "./pagesDesFigures";
import { figureDuResume, type HistorySummary, type ResumeFigure } from "../../schemas/blocks/historySummary";
import { NPC_SHEET_BY_ARCHETYPE } from "../../rules/npcSheet";
import { MONDE_ESSAI } from "./mondeEssai";

const general: ResumeFigure = ["Dalord Dary", 0, 0, "c-grane", null, "s-grania", "v-hornver", 950, null, ["war_end:990:s-grania+s-vriia"], 8];
const heroine: ResumeFigure = ["Nant Quenin", 2, 3, null, null, null, "v-ostral", 700, 760, ["epidemic:740:v-ostral"], 6];
const fondateur: ResumeFigure = ["Orsves Orsel", 1, 2, null, ["orsel", "Orsel"], "s-grania", "v-hornver", 70, 140, ["founding:100:v-hornver"], 9];

const resume = { __v: 1, startYear: 0, presentYear: 1000, climate: { globalAnomalyC: 0, centuryTrendC: 0 }, towns: [], states: [], ruins: [], grudges: [], figures: [general, heroine, fondateur] } as HistorySummary;

describe("figuresANaitre (V3.2-200)", () => {
  it("les figures de ces villes, sans celles déjà nées, les plus marquantes d'abord", () => {
    expect(figuresANaitre(resume, ["v-hornver"], new Set()).map((f) => f.name)).toEqual(["Orsves Orsel", "Dalord Dary"]);
    expect(figuresANaitre(resume, ["v-hornver"], new Set(["figure:founding:100:v-hornver"])).map((f) => f.name)).toEqual(["Dalord Dary"]);
    expect(figuresANaitre(resume, ["v-hornver", "v-ostral"], new Set(), 1)).toHaveLength(1);
    expect(figuresANaitre({ ...resume, figures: undefined }, ["v-hornver"], new Set())).toEqual([]);
  });
});

describe("la page d'une figure", () => {
  it("l'infobox dit rôle, genre, dates, peuple, maison et État, sans genre au rôle", () => {
    const box = infoboxDeFigure(figureDuResume(general), resume, MONDE_ESSAI);
    expect(box.entries).toContainEqual({ label: "Mort", value: "En vie au présent" });
    expect(box.entries).toContainEqual({ label: "État", value: "Grania" });
    expect(infoboxDeFigure(figureDuResume(fondateur), resume, MONDE_ESSAI).entries).toContainEqual({ label: "Maison", value: "Orsel" });
  });

  it("la section Histoire reprend le titre de la frise, sinon une phrase générique", () => {
    const frise = [{ id: "history:war_end:990:s-grania+s-vriia", date: { year: 990, month: null, day: null, precision: "year" as const, end: null, label: null }, kind: "war" as const, title: "Paix entre Grania et Vriia", summary: "", visibility: { level: "gm" as const, scopeId: null } }];
    const lignes = histoireDeFigure(figureDuResume(general), frise);
    expect(lignes.map((l) => l.year)).toEqual([950, 990]);
    expect(lignes[1]!.text).toBe("Paix entre Grania et Vriia. L'armée suit cette figure.");
    expect(histoireDeFigure(figureDuResume(heroine), []).map((l) => l.text)).toEqual(["Naissance.", "Une épidémie. Cette figure s'y illustre.", "Mort."]);
  });

  it("ses traits physiques sont à graine fixe ; une maison garde les siens d'une génération à l'autre (V4-33)", () => {
    const gens = { graine: 5, peuples: [] };
    expect(traitsDeFigure(figureDuResume(general), resume, gens)).toEqual(traitsDeFigure(figureDuResume(general), resume, gens));
    const membre = (maison: string | null, annee: number): ResumeFigure => ["X", 0, 0, null, maison ? [maison, maison] : null, null, "v", annee, annee + 40, [`war_end:${annee}:${maison}`], 5];
    const communs = (maison: (i: number) => string | null) => {
      let n = 0;
      for (let i = 0; i < 150; i++) {
        const [a, b] = [membre(maison(i), 900 - i), membre(maison(i), 956 - i)];
        const [x, y] = [a, b].map((f) => traitsDeFigure(figureDuResume(f), { ...resume, figures: [a, b] }, gens).entries.slice(0, 5).map((e) => e.value));
        n += x!.filter((v, k) => v === y![k]).length;
      }
      return n / 150;
    };
    expect(communs((i) => `m${i}`)).toBeGreaterThan(communs(() => null) + 0.3);
  });

  it("une figure d'un peuple nain est naine, où qu'elle ait vécu, et ses cheveux blanchissent à son rythme (V4-32)", () => {
    const nain = { key: "dwarf", name: "Nain", lifespan: 350, adult: 50 };
    const traits = (especes: Map<string, typeof nain>, i: number, naissance: number) => {
      const f: ResumeFigure = ["X", 0, 0, "c-grane", i % 2 ? ["m", "m"] : null, null, "v", naissance, null, [`war_end:${i}:x`], 5];
      return Object.fromEntries(traitsDeFigure(figureDuResume(f), { ...resume, figures: [f] }, { graine: 5, peuples: [], especes }).entries.map((e) => [e.label, e.value]));
    };
    const cent = Array.from({ length: 100 }, (_, i) => i);
    expect(new Set(cent.map((i) => traits(new Map([["c-grane", nain]]), i, 900).Stature)).size).toBe(1);
    expect(new Set(cent.map((i) => traits(new Map(), i, 900).Stature)).size).toBeGreaterThan(1);
    const blancs = (especes: Map<string, typeof nain>) => cent.filter((i) => /gris|blanc|poivre/i.test(String(traits(especes, i, 900).Cheveux))).length;
    expect(blancs(new Map())).toBeGreaterThan(80);
    expect(blancs(new Map([["c-grane", nain]]))).toBe(0);
  });

  it("chaque rôle a une fiche allégée prévue", () => {
    for (const a of Object.values(ARCHETYPE_DE_FIGURE)) expect(NPC_SHEET_BY_ARCHETYPE[a]).toBeTruthy();
  });
});
