import { describe, expect, it } from "vitest";
import { laLangue, langueIciFr, ligneDeVieFr, partFr, phraseDuChangementDeLangue, titreDeLaLangue } from "@/src/i18n/languesFr";
import { entendreIci, zLanguageBlockData, type LanguageBlockData } from "../../schemas/blocks/language";
import type { HistorySummary } from "../../schemas/blocks/historySummary";
import type { ParlersDeVille } from "../parlers";
import { languesDeLaVille, pageDUneLangue } from "./pageDUneLangue";

/** V4-382 — ce que la page d'une langue dit, et ce qu'elle tait. */

const vrien = { key: "c-vrie", name: "Vriens" };
const fille = { key: "c-vrelin", name: "Vrelins", from: "c-vrie" };
const granois = { key: "c-grane", name: "Granois" };
const secret = { key: "c-secret", name: "Oubliés", from: "c-vrie" };
const ville = (id: string, name: string) => ({ place: { kind: "entity" as const, id }, name, day: 3, date: null });
const data: LanguageBlockData = { __v: 1, key: "c-vrie", name: "Vriens", heard: [ville("p1", "Ostral"), ville("p2", "Port-Gris")] };
const resume = { present: { languages: { peoples: [["c-vrie", "Vriens", null], ["c-vrelin", "Vrelins", "c-vrie"], ["c-grane", "Granois", null], ["c-secret", "Oubliés", "c-vrie"]], strength: [2, 1, 0, 1], trade: [], courts: [], cults: [], scholarly: [] } } } as unknown as HistorySummary;
const entree = (annee: number, site: string, from: typeof vrien, to: typeof vrien) => ({ id: `history:language_shift:${annee}:${site}`, date: { year: annee } as never, summary: phraseDuChangementDeLangue({ from, to, reason: "court" }) });
const page = (x: Partial<Parameters<typeof pageDUneLangue>[0]> = {}) =>
  pageDUneLangue({
    data,
    entendues: new Set(["c-vrie", "c-vrelin"]),
    parVille: new Map<string, ParlersDeVille>([["p1", { people: vrien, others: [granois], shares: [7, 3], court: vrien }], ["p2", { people: granois, shares: [10] }]]),
    siteDeLaPage: new Map([["p1", "s1"], ["p2", "s2"], ["p3", "s3"]]),
    resume,
    frise: [entree(800, "s2", vrien, granois), entree(640, "s1", fille, vrien), entree(700, "s3", granois, vrien), entree(710, "s1", granois, fille), { id: "history:founding:s1", date: { year: 1 } as never, summary: "" }],
    ...x,
  });

describe("la page d'une langue", () => {
  it("sa force, les villes où il l'a entendue, et ce qu'elle y est", () => {
    const p = page();
    expect(p.force).toBe("receding");
    expect(p.villes.map((v) => [v.nom, v.ici])).toEqual([["Ostral", { part: 7, premiere: true, roles: ["court"] }], ["Port-Gris", null]]);
    expect(p.villes.map((v) => langueIciFr(v.ici!))).toEqual(["première langue, sept personnes sur dix, langue du trône", "on ne l'y entend plus"]);
  });
  it("sa vie : les seules villes où il l'a entendue, la plus ancienne d'abord ; une langue jamais entendue n'est pas nommée", () => {
    expect(page().vie.map((v) => "autre" in v ? [v.annee, v.ville, v.genre, v.autre?.key ?? null] : [])).toEqual([[640, "Ostral", "gagne", "c-vrelin"], [800, "Port-Gris", "perd", null]]);
    const lignes = page().vie.map(ligneDeVieFr);
    expect(lignes[1]).toBe("On la quitte à Port-Gris, pour une autre langue. C'est la langue de qui gouverne.");
    expect(JSON.stringify(page())).not.toMatch(/Granois|Oubliés|c-grane|c-secret/);
  });
  it("interdite en public par la loi d'ici, puis revenue au grand jour (V4-425)", () => {
    const p = page({ parVille: new Map<string, ParlersDeVille>([["p1", { people: vrien, court: granois, policy: "forbidden", shares: [10] }]]), frise: [{ id: "history:language_revived:820:s2:c-vrie", date: { year: 820 } as never, summary: "" }, { id: "history:language_revived:820:s3:c-vrie", date: { year: 820 } as never, summary: "" }] });
    expect(langueIciFr(p.villes[0]!.ici!)).toMatch(/, interdite en public$/);
    expect(p.vie.map(ligneDeVieFr)).toEqual(["Longtemps interdite à Port-Gris, elle s'y parle de nouveau au grand jour."]);
  });
  it("sa mère et ses filles, seulement si elles ont leur page", () => {
    expect(page().filles.map((l) => l.key)).toEqual(["c-vrelin"]);
    expect(page({ data: { ...data, key: "c-vrelin", name: "Vrelins" } }).meres.map((l) => l.key)).toEqual(["c-vrie"]);
    expect(page({ data: { ...data, key: "c-secret", name: "Oubliés" }, entendues: new Set(["c-secret"]) }).meres).toEqual([]);
  });
  it("une langue née de deux autres, puis morte (V4-381) : ses deux mères, sa naissance et sa mort", () => {
    const nee = { key: "langue:4", name: "Vorane" };
    const l = resume.present!.languages!;
    const avec = { present: { languages: { ...l, peoples: [...l.peoples, ["langue:4", "Vorane", "c-vrie", "c-grane", 900]], strength: [...l.strength!, 3] } } } as unknown as HistorySummary;
    const p = page({ resume: avec, data: { ...data, ...nee, heard: [] }, entendues: new Set(["c-vrie", "c-grane", "langue:4"]), frise: [{ id: "history:language_born:700:langue:4", date: { year: 700 } as never, summary: "" }] });
    expect([p.force, p.meres.map((x) => x.key), p.vie]).toEqual(["dead", ["c-vrie", "c-grane"], [{ genre: "nait", annee: 700 }, { genre: "meurt", annee: 900 }]]);
    expect(p.vie.map(ligneDeVieFr).join(" ")).not.toMatch(/undefined/);
    expect(titreDeLaLangue(nee)).toBe("Langue Vorane");
  });
  it("une langue des règles dit son espèce, et n'a pas d'histoire", () => {
    const p = page({ data: { ...data, key: "dwarvish", name: "Nain" }, parVille: new Map([["p1", { rules: 1 as const, people: { key: "dwarvish", name: "Nain" }, shares: [8] }]]) });
    expect([p.force, p.espece, p.vie, p.filles]).toEqual([null, "dwarf", [], []]);
    expect(p.villes[0]!.ici).toEqual({ part: 8, premiere: true, roles: [] });
    expect("ici" in p.villes[1]!).toBe(false);
  });
  it("sans histoire, il reste ses souvenirs", () => {
    const p = page({ resume: undefined, parVille: new Map(), frise: [] });
    expect([p.force, p.meres, p.filles, p.vie, p.villes.length]).toEqual([null, [], [], [], 2]);
  });
});

describe("le souvenir et les mots", () => {
  it("une ville une seule fois", () => {
    expect(entendreIci(data, ville("p1", "Ostral"))).toBeNull();
    const plus = entendreIci(data, ville("p3", "Vieux-Pont"))!;
    expect(plus.heard).toHaveLength(3);
    expect(zLanguageBlockData.safeParse(plus).success).toBe(true);
  });
  it("les parts et les titres se disent", () => {
    expect([null, 0, 1, 5, 10].map(partFr)).toEqual([null, "quelques familles", "une personne sur dix", "cinq personnes sur dix", "presque tout le monde"]);
    expect([titreDeLaLangue({ key: "dwarvish", name: "Nain" }), titreDeLaLangue({ key: "common-sign", name: "Langue des signes commune" }), titreDeLaLangue(vrien)]).toEqual(["Nain (langue)", "Langue des signes commune", `Langue${laLangue(vrien).slice("la langue".length)}`]);
  });
  it("le MJ lit toutes les langues d'une ville, la première d'abord", () => {
    expect(languesDeLaVille({ people: vrien, others: [granois], shares: [6, 4], trade: secret }).map((x) => [x.langue.key, x.ici.part])).toEqual([["c-vrie", 6], ["c-grane", 4], ["c-secret", null]]);
  });
});
