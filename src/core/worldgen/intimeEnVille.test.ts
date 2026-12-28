import { describe, expect, it } from "vitest";
import type { Penchant } from "../psyche/orientation";
import { penchantsOf } from "../psyche/orientation";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import { accueilDeLUnion, facetteDeLUsage, suiteDUneLiaison, unionsAdmises, usagesConnus, usagesDeLIntime, type Intimates } from "./intime";
import { cacheUnAmour, estAdulteDIntimite, phraseDeLaSituation, situationIntimeDe, unionPunie, type PersonneIntime } from "./intimeEnVille";
import type { Mores } from "./moeurs";

const ville = (intimates: Intimates | undefined, mores: Mores = [0, 0, 0, 0, 0, 0]): SettlementBlockData =>
  zSettlementBlockData.parse({
    __v: 1,
    seed: 7,
    population: 5_000,
    zone: "bourg",
    wealth: "correcte",
    biome: "grassland",
    history_present: { stability: 0.6, famine: null, epidemic: null, refugees: 0, war: null, mores, ...(intimates ? { intimates } : {}) },
  });
/** Une ville stricte, pieuse et autoritaire ; une ville libre. */
const stricte = ville([-8, -8, -8, -8], [-6, -7, -4, 7, 0, 0]);
const libre = ville([8, 8, 8, 8], [6, 7, 5, -6, 3, 0]);

const personne = (seed: number, p: Partial<PersonneIntime> = {}): PersonneIntime => ({ seed, age: 40, adulte: 18, archetype: "artisan", ...p });
const penchants = (p: Penchant) => ({ sexual: p, romantic: p });
const tirer = (n: number, v: SettlementBlockData, p: Partial<PersonneIntime> = {}) => Array.from({ length: n }, (_, k) => situationIntimeDe(personne(k * 7_919 + 1, p), v));

describe("les usages de l'intime (V4-49)", () => {
  it("deux villes de mœurs opposées n'admettent pas les mêmes unions, et la même liaison n'y a pas la même suite", () => {
    const [a, b] = [usagesDeLIntime(stricte.history_present)!, usagesDeLIntime(libre.history_present)!];
    expect(unionsAdmises(a)).toEqual([{ memeGenre: false, dejaUni: false, accueil: "wed" }]);
    expect(unionsAdmises(b)).toHaveLength(4);
    expect(accueilDeLUnion(a, { memeGenre: true, dejaUni: false })).toBe("refused");
    for (const liaison of [{ memeGenre: true, adultere: false }, { memeGenre: false, adultere: true }]) {
      expect(suiteDUneLiaison(a, liaison, unionPunie(stricte))).toBe("punished");
      expect(suiteDUneLiaison(b, liaison, unionPunie(libre))).toBe("none");
    }
    // Sans loi pour la punir, la même faute reste un scandale.
    expect(suiteDUneLiaison(a, { memeGenre: true, adultere: false }, false)).toBe("scandal");
  });

  it("une histoire plus ancienne n'a pas d'usages, donc pas de situation", () => {
    expect(usagesDeLIntime(ville(undefined).history_present)).toBeNull();
    expect(situationIntimeDe(personne(3), ville(undefined))).toBeNull();
  });

  it("le personnage ne connaît que les usages dont il a la facette", () => {
    expect(usagesConnus(["law:theft", facetteDeLUsage("separation"), facetteDeLUsage("couple"), "custom:inconnu"])).toEqual(["couple", "separation"]);
  });
});

describe("la situation d'une personne (V4-49)", () => {
  it("à graine fixe, la même personne a la même situation", () => {
    expect(tirer(50, stricte)).toEqual(tirer(50, stricte));
  });

  it("jamais avant dix-huit ans, ni avant la maturité de son espèce, ni sans âge connu", () => {
    for (const v of [stricte, libre]) {
      for (let age = 0; age < 18; age++) for (const adulte of [10, 14, 18]) expect(tirer(40, v, { age, adulte }).every((s) => s === null), `${age} ans, adulte à ${adulte}`).toBe(true);
      for (const age of [18, 40, 99]) expect(tirer(40, v, { age, adulte: 100 }).every((s) => s === null)).toBe(true);
      expect(tirer(40, v, { age: null }).every((s) => s === null)).toBe(true);
    }
    // Une espèce qui mûrit vite ne descend jamais sous le plancher.
    expect(estAdulteDIntimite(17, 12)).toBe(false);
    expect(estAdulteDIntimite(18, 12)).toBe(true);
    expect(estAdulteDIntimite(100, 100)).toBe(true);
  });

  it("une union choisie suit son orientation ; seule une union imposée peut la contredire", () => {
    for (const v of [stricte, libre, ville([0, 0, 0, 0])]) {
      for (const [p, attendu] of [["same", true], ["other", false]] as const) {
        for (const s of tirer(300, v, { penchants: penchants(p) })) if (s!.memeGenre !== null && !s!.imposee) expect(s!.memeGenre).toBe(attendu);
        for (const s of tirer(300, v, { penchants: penchants(p) })) if (s!.liaison) expect(s!.liaison.memeGenre).toBe(attendu);
      }
      const seuls = tirer(300, v, { penchants: penchants("none") });
      expect(seuls.every((s) => s!.liaison === null && (s!.etat === "single" || s!.imposee))).toBe(true);
    }
  });

  it("les usages décident : on s'aime au grand jour ici, on se cache là", () => {
    const ici = tirer(400, libre, { penchants: penchants("same") });
    const la = tirer(400, stricte, { penchants: penchants("same") });
    expect(ici.filter((s) => s!.etat === "married" && s!.memeGenre).length).toBeGreaterThan(80);
    expect(ici.some((s) => cacheUnAmour(s) || s!.imposee)).toBe(false);
    expect(la.some((s) => s!.memeGenre)).toBe(false);
    expect(la.filter(cacheUnAmour).length).toBeGreaterThan(120);
    expect(la.some((s) => s!.veutPartir)).toBe(true);
  });

  it("l'âge compte : plus de personnes seules au début, plus de veuvages à la fin, à l'échelle de l'espèce", () => {
    const part = (age: number, etat: string, adulte = 18) => tirer(600, ville([0, 3, 3, 0]), { age, adulte }).filter((s) => s!.etat === etat).length / 600;
    expect(part(20, "single")).toBeGreaterThan(part(45, "single") + 0.15);
    expect(part(75, "widowed")).toBeGreaterThan(part(30, "widowed") + 0.1);
    // Une personne elfe de 120 ans sort à peine de l'enfance.
    expect(part(120, "single", 100)).toBeGreaterThan(0.5);
  });

  it("un lien écrit au wiki l'emporte", () => {
    for (const s of tirer(100, stricte, { unionEcrite: "married" })) expect(s!.etat).toBe("married");
  });

  it("se dit en mots, sobrement, sans aucun nombre", () => {
    for (const s of [...tirer(200, stricte), ...tirer(200, libre)]) expect(phraseDeLaSituation(s!)).not.toMatch(/\d|undefined/);
  });

  it("l'orientation de la fiche l'emporte sur le tirage", () => {
    const o = { sexual: { genders: ["f" as const], note: "" }, romantic: { genders: [], note: "" }, relational: { style: null, note: "" } };
    expect(penchantsOf("x", o, ["she"])).toEqual({ sexual: "same", romantic: "none" });
    expect(penchantsOf("x", o, ["he"])).toEqual({ sexual: "other", romantic: "none" });
    expect(penchantsOf("x", null, [])).toEqual(penchantsOf("x", undefined, ["he"]));
  });
});

describe("les maisons closes (V4-217)", () => {
  it("la loi de l'État l'emporte sur l'usage ; sans loi connue, l'usage reste", () => {
    const usage = (intimates: [number, number, number, number], brothels?: number) => usagesDeLIntime({ intimates, ...(brothels === undefined ? {} : { vice: { laws: [0, 0, brothels, 0] } }) })!.sex_work;
    expect([usage([0, 0, 0, 8]), usage([0, 0, 0, 8], 4)]).toEqual(["recognised", "forbidden"]);
    expect([usage([0, 0, 0, -8]), usage([0, 0, 0, -8], 0), usage([0, 0, 0, -8], 2)]).toEqual(["forbidden", "tolerated", "recognised"]);
  });
});
