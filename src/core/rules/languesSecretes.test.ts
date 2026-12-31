import { describe, expect, it } from "vitest";
import { comprendLesSignes, connaitLaSecrete, DANGERS_MARQUES, dangerAnnonce, enSignes, sourceMarquee } from "./languesSecretes";
import { lireLInscription, paroleDesInscriptions } from "./inscriptions";

/** V4-383 — lire, et les trois langues secrètes. */
const nain = { key: "dwarvish", name: "Nain" };

describe("une inscription", () => {
  it("non lue, ne livre que sa langue", () => {
    const vue = lireLInscription({ langue: nain, dit: "le roi dort sous la dalle" }, () => false);
    expect(vue).toEqual({ lue: false, langue: nain });
    expect(JSON.stringify(vue)).not.toContain("dalle");
  });
  it("lue, ou là où tout le monde se comprend, dit tout", () => {
    expect(lireLInscription({ langue: nain, dit: "x" }, (l) => l.key === "dwarvish")).toEqual({ lue: true, dit: "x" });
    expect(lireLInscription({ langue: null, dit: "x" }, () => false)).toEqual({ lue: true, dit: "x" });
  });
  it.each([
    ["Je lis les inscriptions.", "lire"], ["Je déchiffre la stèle", "lire"], ["Je recopie les inscriptions.", "copier"], ["Je fais traduire les inscriptions par un scribe.", "scribe"],
    ["Je montre ma copie au scribe", "scribe"], ["Je lis le livre ancien.", null], ["Je m'approche de la stèle.", null],
  ])("« %s » : %s", (phrase, geste) => expect(paroleDesInscriptions(phrase)).toBe(geste));
});

describe("les langues secrètes", () => {
  it("viennent de la fiche", () => {
    const l = { origine: nain, choisies: [], regles: ["druidic"], dites: [] };
    expect([connaitLaSecrete(l, "druidic"), connaitLaSecrete(l, "thieves-cant"), connaitLaSecrete(undefined, "druidic")]).toEqual([true, false, false]);
  });
  it("une marque druidique annonce un danger du chemin sur deux, jamais des gens", () => {
    const annonces = (key: string) => Array.from({ length: 200 }, (_, seed) => dangerAnnonce({ key, seed })).filter((x) => x !== null).length;
    for (const d of DANGERS_MARQUES) expect(Math.abs(annonces(d) - 100)).toBeLessThan(35);
    expect(annonces("brigands") + annonces("pelerins")).toBe(0);
    const sources = Array.from({ length: 1_000 }, (_, heure) => sourceMarquee(1, { cle: "a|b|road", jour: 1, heure })).filter(Boolean).length;
    expect(Math.abs(sources - 50)).toBeLessThan(30);
  });
  it("les signes : une phrase, et qui les comprend", () => {
    expect(["Je dis à Bram, en signes, que Berton brûle", "Je signe à Bram que Berton brûle", "Je fais signe à Bram", "Je lui dis que Berton brûle"].map(enSignes)).toEqual([true, true, false, false]);
    expect(comprendLesSignes({ id: "x", langues: "Commun, Langue des signes commune" })).toBe(true);
    const part = (archetype?: string) => Array.from({ length: 600 }, (_, i) => comprendLesSignes({ id: `p${i}`, archetype })).filter(Boolean).length / 600;
    expect(part()).toBeLessThan(0.14);
    expect(part("malfrat")).toBeGreaterThan(0.25);
  });
});
