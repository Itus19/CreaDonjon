import { describe, expect, it } from "vitest";
import { phraseDeLaCoutume, phraseDeLaFeteDuJour, phraseDeLaTenueDe, phraseDeLaTenueDIci, phraseDuManquement } from "../../i18n/coutumesFr";
import { sansCoutumes } from "../rules/coutumesEtat";
import type { TenueDuPersonnage } from "../rules/tenue";
import type { CalendarConfig } from "../calendar/types";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import { CLES_DE_PRATIQUES, rangDeCran, type Cran, type Pratique } from "./coutumes";
import { coutumesMarquantes, delitDuManquement, EN_JEU, fetesDuJour, manquementsDeLaTenue, manquementsDesActes, onChome, prochainesFetes, releverLesManquements, retenirLaVille, suiteDuManquement, tenueDe, type Manquement } from "./coutumesEnVille";
import { fetesDeLAnnee } from "./culture/fetes";
import { CORPS, tenueDeLaVille } from "./culture/tenue";
import { CLES_DES_USAGES } from "./intime";
import { jugementDeLaPratique } from "./jugementDesCoutumes";
import { loiDeLaVille } from "./loi";
import { portraitsDe } from "./portraits";
import { NOUVELLES_VALEURS, type NouvelleValeur } from "./valeurs";

function ville(p: { valeurs?: Partial<Record<NouvelleValeur, number>>; crans?: Partial<Record<Pratique, Cran>>; customs?: SettlementBlockData["customs"]; mores?: number[]; temp?: number; seed?: number } = {}): SettlementBlockData {
  return zSettlementBlockData.parse({
    __v: 1, seed: p.seed ?? 7, population: 5_000, zone: "bourg", wealth: "correcte", biome: "temperate_deciduous_forest", climate: { mean_temp_c: p.temp ?? 22 },
    ...(p.crans || p.customs ? { customs: { ...p.customs, ...(p.crans ? { crans: p.crans } : {}) } } : {}),
    history_present: { stability: 0.6, famine: null, epidemic: null, war: null, refugees: 0, mores: p.mores ?? [0, 0, 0, 0, 0, 0], intimates: [0, 0, 0, 0], values: NOUVELLES_VALEURS.map((v) => p.valeurs?.[v] ?? 0), customs: 1 },
  });
}
const NATURISTE = { modesty: 9, decorum: -6, purity: -3 };
const PUDIQUE = { modesty: -9, decorum: 7, purity: 5 };
const vetu: TenueDuPersonnage = { corps: "covered", tete: "covered", armee: false };
const nu: TenueDuPersonnage = { ...vetu, corps: "nude" };
const ici = { jour: 3, heure: 80, temoins: 2, excusable: false, actes: [] };
const CAL: CalendarConfig = { ...({ weekdays: ["A", "B", "C", "D", "E", "F", "G"].map((name) => ({ name })), months: Array.from({ length: 12 }, (_, i) => ({ name: `M${i}`, days: 30 })), weekdayEpoch: 0, coldestMonth: 1 } as unknown as CalendarConfig) };

describe("ce à quoi le personnage manque (V4-271)", () => {
  it("dans un pays naturiste, l'habit se remarque ; aller nu n'y surprend personne", () => {
    const v = ville({ valeurs: NATURISTE });
    expect(manquementsDeLaTenue(nu, v)).toEqual([]);
    const m = manquementsDeLaTenue(vetu, v);
    expect(m[0]).toMatchObject({ pratique: "public_nudity", sens: "omis" });
    const { suite } = releverLesManquements({ releves: {} }, { ...ici, tenue: m });
    expect(suite?.suite).toBe("regards");
    expect(phraseDuManquement(m[0]!, "regards", "Ada", { mature: true, garde: true })).toContain("garde ses habits");
    // Par grand froid, tout le monde se couvre : l'habit ne dit plus rien.
    expect(manquementsDeLaTenue(vetu, ville({ valeurs: NATURISTE, temp: -5 })).filter((x) => x.pratique === "public_nudity" && x.cran === "private")).toEqual([]);
  });

  it("dans un pays pudique, aller nu encourt la peine de la loi, après un avertissement", () => {
    const v = ville({ valeurs: PUDIQUE, mores: [0, 0, 0, 6, 0, 0] });
    const tenue = manquementsDeLaTenue(nu, v);
    expect(tenue[0]!.pratique).toBe("public_nudity");
    expect(rangDeCran(tenue[0]!.cran)).toBeGreaterThanOrEqual(rangDeCran("punished"));
    expect(delitDuManquement(tenue[0]!)).toBe("indecency");
    expect(loiDeLaVille(v).peines.indecency).not.toBe("tolerated");
    const un = releverLesManquements({ releves: {} }, { ...ici, tenue, excusable: true });
    expect(un.suite?.suite).toBe("avertissement");
    // La même heure : on lui laisse le temps ; l'heure d'après, la peine ; puis plus rien avant le lendemain.
    expect(releverLesManquements(un.vue, { ...ici, tenue: [tenue[0]!] }).suite).toBeNull();
    const deux = releverLesManquements(un.vue, { ...ici, heure: 81, tenue });
    expect(deux.suite?.suite).toBe("peine");
    expect(deux.vue.prevenus).toBeUndefined();
    expect(releverLesManquements(deux.vue, { ...ici, heure: 82, tenue: [tenue[0]!] }).suite).toBeNull();
    // Rhabillé à temps : l'avertissement tombe.
    expect(releverLesManquements(un.vue, { ...ici, heure: 81, tenue: [] }).vue.prevenus).toBeUndefined();
  });

  it("sans témoin, rien ; l'étranger n'est repris qu'une fois ; un scandale jette un froid de sept jours", () => {
    const tenue: Manquement[] = [{ pratique: "bare_head", sens: "fait", cran: "shunned" }];
    expect(releverLesManquements({ releves: {} }, { ...ici, tenue, temoins: 0 })).toEqual({ vue: { releves: {} }, suite: null });
    const un = releverLesManquements({ releves: {} }, { ...ici, tenue, excusable: true });
    expect(un).toMatchObject({ suite: { suite: "excuse" }, vue: { excuse: true } });
    const deux = releverLesManquements(un.vue, { ...ici, jour: 4, heure: 100, tenue, excusable: true });
    expect(deux).toMatchObject({ suite: { suite: "scandale" }, vue: { froid: { jusqua: 11 } } });
    expect(suiteDuManquement({ pratique: "bare_head", sens: "fait", cran: "accepted" }, { excusable: false, dure: true, prevenu: false })).toBe("rien");
  });

  it("une arme due ou punie, un visage voilé attendu : ce que le MJ écrit l'emporte partout", () => {
    expect(manquementsDeLaTenue(vetu, ville({ crans: { bear_arms: "due", veiled_face: "due" } })).map((m) => `${m.pratique}:${m.sens}`)).toEqual(expect.arrayContaining(["bear_arms:omis", "veiled_face:omis"]));
    const v = ville({ valeurs: NATURISTE, crans: { public_nudity: "punished" } });
    expect(jugementDeLaPratique("public_nudity", v)).toBe("punished");
    expect(loiDeLaVille(v).peines.indecency).not.toBe("tolerated");
    expect(jugementDeLaPratique("steal", ville({ crans: { steal: "accepted" } }))).toBe("accepted");
    expect(coutumesMarquantes(ville({ crans: { usury: "unthinkable" } }))[0]).toEqual({ pratique: "usury", cran: "unthinkable" });
    expect(portraitsDe(ville({ customs: { portrait: "festive" } }))).toEqual(["festive"]);
    expect(portraitsDe(ville({ valeurs: PUDIQUE, customs: { portrait: "none" } }))).toEqual([]);
  });

  it("les actes : un sort, un repas un jour de jeûne, une vente un jour chômé, une tombe ouverte, jamais une phrase qui nie", () => {
    const tout = Object.fromEntries(EN_JEU.map((p) => [p, "shunned"])) as Partial<Record<Pratique, Cran>>;
    const v = ville({ crans: tout });
    const jeune = [{ genre: "fast", motif: null, jour: null, duree: 1, gestes: ["fast", "rest"] }] as never;
    const lus = (texte: string, plus: object = {}) => manquementsDesActes({ texte, fetes: [], ...plus }, v).map((m) => m.pratique);
    expect(lus("Je lance le sort", { sort: "raise-dead" })).toEqual(["raise_dead"]);
    expect(lus("Je mange du pain", { fetes: jeune })).toEqual(["break_fast"]);
    expect(lus("J'achète une corde", { echange: { groupe: "goods", article: "corde" }, fetes: jeune })).toEqual(["work_on_rest_day"]);
    expect(lus("J'ouvre la vieille tombe")).toEqual(["disturb_dead"]);
    expect(lus("Je me saoule au comptoir")).toEqual(["drunkenness"]);
    expect(lus("Je ne mange pas", { fetes: jeune })).toEqual([]);
    expect(lus("Je salue tout le monde")).toEqual([]);
  });
});

describe("la tenue des gens, les fêtes et les phrases", () => {
  it("aucune tenue ne sort pour une personne mineure ou d'âge inconnu ; les adultes suivent leur ville à un cran près", () => {
    const v = ville({ valeurs: NATURISTE });
    expect(tenueDe({ seed: 1, adulte: false }, v)).toBeNull();
    const d = Array.from({ length: 60 }, (_, seed) => Math.abs(CORPS.indexOf(tenueDe({ seed, adulte: true }, v)!.corps) - CORPS.indexOf(tenueDeLaVille(v).corps)));
    expect(Math.max(...d)).toBe(1);
    expect(d.filter((x) => x === 0).length).toBeGreaterThan(30);
  });

  it("une fête de plusieurs jours tient tous ses jours, même à cheval sur l'année ; celle du MJ aussi", () => {
    const v = ville({ valeurs: { law: 5, ancestors: 6 }, customs: { fetes: [{ nom: "la Nuit des Ponts", mois: 12, jour: 29, duree: 4, gestes: ["rest", "dance"] }] } });
    const le = (month: number, day: number, year = 5) => fetesDuJour(v, CAL, { year, month, day }).filter((f) => f.nom);
    expect(le(12, 28)).toHaveLength(0);
    expect(le(12, 30)).toHaveLength(1);
    expect(le(1, 2)).toHaveLength(1);
    expect(le(1, 3)).toHaveLength(0);
    expect(onChome(le(1, 1))).toBe(true);
    expect(phraseDeLaFeteDuJour(le(1, 1)[0]!)).toBe("Aujourd'hui, c'est la Nuit des Ponts : on chôme, on danse.");
    const chomes = Array.from({ length: 28 }, (_, i) => fetesDuJour(v, CAL, { year: 5, month: 6, day: i + 1 }).filter((f) => f.genre === "rest_day").length);
    expect(fetesDeLAnnee(v, CAL).some((f) => f.genre === "rest_day")).toBe(true);
    expect(chomes.reduce((a, b) => a + b, 0)).toBe(4);
    expect(prochainesFetes(v, CAL, { year: 5, month: 12, day: 28 }, 1)[0]).toMatchObject({ dans: 1 });
    expect(fetesDuJour(v, null, null)).toEqual([]);
  });

  it("aucune phrase ne montre un nombre, et le réglage coupé ne nomme pas la nudité", () => {
    for (const seed of [1, 2, 3]) for (const c of coutumesMarquantes(ville({ valeurs: PUDIQUE, seed }))) expect(phraseDeLaCoutume(c)).not.toMatch(/\d|undefined/);
    const nue = tenueDeLaVille(ville({ valeurs: NATURISTE }));
    for (const suite of ["regards", "excuse", "scandale", "avertissement", "peine"] as const) for (const pratique of EN_JEU) for (const sens of ["fait", "omis"] as const) {
      const m = { pratique, sens, cran: "shunned" } as const;
      expect(phraseDuManquement(m, suite, "Ada", { mature: true, garde: true })).not.toMatch(/undefined|\d/);
      expect(phraseDuManquement(m, suite, "Ada", { mature: false, garde: false })).not.toMatch(/\bnue?s?\b(?!\w)(?<!tête nue)|corps|vêtement/);
    }
    expect(phraseDeLaTenueDIci(nue, false)).not.toMatch(/nu\b|vêtement/);
    expect(phraseDeLaTenueDe("Bram", nue, false)).toBeNull();
  });

  it("les clés de coutume ne se confondent pas avec les usages de l'intime ; on ne retient que quarante villes", () => {
    expect(EN_JEU.filter((p) => (CLES_DES_USAGES as readonly string[]).includes(p))).toEqual([]);
    expect(EN_JEU.every((p) => CLES_DE_PRATIQUES.includes(p))).toBe(true);
    let c = sansCoutumes();
    for (let i = 0; i < 50; i++) c = retenirLaVille(c, `v${i}`, { releves: {} });
    expect(Object.keys(c.villes)).toHaveLength(40);
    expect(c.villes.v49).toBeDefined();
  });
});
