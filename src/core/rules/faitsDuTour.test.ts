import { describe, expect, it } from "vitest";
import { contagionDuSrd } from "./afflictions";
import { argentDuTour, faitDuFleau, faitDUneMort, faitsDesChocs, faitsDesHautsFaits, faitsDuTour, lireDestructionDeReserves, partDesReserves, type HautFaitConnu } from "./faitsDuTour";
import { applyRegimeEffect, DEFAULT_REGIME_BLOCK_DATA } from "../worldgen/regime";

const quand = { annee: 354, saison: 2 };
const ville = { siteId: "v", population: 900 };

describe("lireDestructionDeReserves (V4-220)", () => {
  it.each([
    ["Je mets le feu au grenier.", "un"],
    ["je vais brûler l'entrepôt à grain", "un"],
    ["J'incendie les greniers de la ville", "tout"],
    ["Mettre le feu aux réserves", "tout"],
    ["J'entre sans bruit, puis je brûle le vieux silo", "un"],
  ])("lit « %s »", (phrase, attendu) => expect(lireDestructionDeReserves(phrase)).toBe(attendu));

  it.each(["Je brûle d'envie de voir le grenier", "Je ne brûle pas le grenier", "Si je brûle le grenier, ils auront faim", "Il met le feu au grenier", "Est-ce que je brûle le grenier ?", "Je dis : « je brûle le grenier »", "Je monte au grenier", "Je brûle la lettre dans le grenier", "J'essaie d'éteindre le grenier"])(
    "ne lit rien dans « %s »",
    (phrase) => expect(lireDestructionDeReserves(phrase)).toBeNull()
  );

  it("un bourg n'a qu'un grenier ; une capitale en a beaucoup", () => {
    expect(partDesReserves("un", 900)).toBe(1);
    expect(partDesReserves("un", 48_000)).toBeLessThan(0.05);
    expect(partDesReserves("tout", 48_000)).toBe(0.5);
  });
});

describe("faitsDuTour", () => {
  const lire = (phrase: string, detail: Record<string, unknown> = {}) => faitsDuTour({ quand, ville, phrase, detail });

  it("un incendie réussi détruit les réserves, et le récit le sait", () => {
    const r = lire("Je mets le feu au grenier");
    expect(r.faits).toEqual([{ id: "reserves_detruites:354:v", genre: "reserves_detruites", annee: 354, saison: 2, ville: "v", force: 1, source: "personnage" }]);
    expect(r.phrases).toHaveLength(1);
  });

  it("un jet raté ou refusé ne brûle rien", () => {
    expect(lire("Je mets le feu au grenier", { check: { verdict: "fail" } }).faits).toEqual([]);
    expect(lire("Je mets le feu au grenier", { resolution: "sans_jet_refus" }).faits).toEqual([]);
  });

  it("compte l'argent qui entre et qui sort, jamais un échange non réglé", () => {
    expect(argentDuTour({ trade: { direction: "buy", status: "settled", price_cp: 1250 } })).toBe(12.5);
    expect(argentDuTour({ trade: { direction: "sell", status: "settled", price_cp: 40_000 } })).toBe(-400);
    expect(argentDuTour({ trade: { direction: "buy", status: "tab", price_cp: 1250 } })).toBe(0);
    expect(argentDuTour({ trade: { direction: "give", status: "settled", price_cp: null } })).toBe(0);
    expect(argentDuTour({ service: { kind: "spell", status: "cast", price_cp: 5000 } })).toBe(50);
    expect(lire("Je lui vends tout le sel", { trade: { direction: "sell", status: "settled", price_cp: 40_000 } }).faits[0]).toMatchObject({ genre: "richesse_deplacee", force: -400 });
    expect(lire("Je regarde la foule").faits).toEqual([]);
  });
});

describe("les autres faits", () => {
  it("seule une contagion qui se propage devient un fléau", () => {
    const contagions = (cles: string[]) => cles.map((c) => contagionDuSrd(c)!);
    expect(faitDuFleau({ quand, ville, contagions: contagions(["sewer-plague"]) })).toBeNull();
    expect(faitDuFleau({ quand, ville, contagions: contagions(["sewer-plague", "cackle-fever"]) })).toMatchObject({ genre: "fleau_porte", force: 0.1 });
  });

  it("une mort garde son rang et dit d'où elle vient", () => {
    expect(faitDUneMort({ quand, victimId: "p", nom: "Aldric", rang: "souverain", etat: "s", parLePersonnage: false })).toMatchObject({ id: "mort_de_notable:354:p", rang: "souverain", force: 0.15, source: "vie_du_monde", titre: "Mort de Aldric" });
  });

  it("l'histoire retient trois hauts faits par an, vus par assez de monde", () => {
    const h = (id: string, gravity: HautFaitConnu["gravity"], witnesses: number): HautFaitConnu => ({ id, kind: "sauvetage", gravity, witnesses, summary: `${id} a sauvé une vie.`, ville: "v" });
    const faits = faitsDesHautsFaits([h("a", "marquant", 4), h("b", "marquant", 6), h("c", "legendaire", 1), h("d", "notable", 50), h("e", "marquant", 9), h("f", "marquant", 8)], quand);
    expect(faits.map((f) => f.titre)).toEqual(["c a sauvé une vie", "e a sauvé une vie", "f a sauvé une vie"]);
  });

  it("additionne les chocs de l'année, par agrégat, d'après les semaines du régime", () => {
    let r = DEFAULT_REGIME_BLOCK_DATA;
    for (const [w, a, d] of [[10, "prosperity", -15], [11, "prosperity", -15], [11, "crime", 20], [60, "stability", -12]] as const) r = applyRegimeEffect(r, w, a, d);
    const anneeDe = (w: number) => 354 + Math.floor(w / 52);
    expect(faitsDesChocs(r, "v", quand, anneeDe).map((f) => [f.id, f.force])).toEqual([["choc_de_regime:354:v:prosperity", -30]]);
    expect(faitsDesChocs(r, "v", { annee: 355, saison: 0 }, anneeDe).map((f) => f.force)).toEqual([-12]);
  });
});
