import { describe, expect, it } from "vitest";
import { zSettlementBlockData, type SettlementBlockData } from "../../schemas/blocks/settlement";
import { DEFAULT_CALENDAR } from "../../calendar/defaultCalendar";
import { NOUVELLES_VALEURS, type NouvelleValeur } from "../valeurs";
import { cultureDuPeuple, MOTIFS, beteInterdite } from "./peuple";
import { tenueDeLaVille } from "./tenue";
import { fetesDeLAnnee } from "./fetes";
import { singulariteDeLaVille } from "./singularite";
import { portraitsDe } from "../portraits";
import { nomDeLaFete, phraseDeLaTenue, phrasesDeLaSingularite } from "@/src/i18n/cultureFr";

interface Opts {
  valeurs?: Partial<Record<NouvelleValeur, number>>;
  mores?: number[];
  sansValeurs?: boolean;
  seed?: number;
  peuple?: string;
  climatDuPeuple?: number | null;
  monde?: number;
  temp?: number;
  biome?: string;
  wealth?: "modeste" | "correcte" | "reputee";
  extra?: Record<string, unknown>;
}

function ville(p: Opts = {}): SettlementBlockData {
  return zSettlementBlockData.parse({
    __v: 1,
    seed: p.seed ?? 7,
    population: 5_000,
    zone: "bourg",
    wealth: p.wealth ?? "correcte",
    biome: p.biome ?? "temperate_deciduous_forest",
    ...(p.temp !== undefined ? { climate: { mean_temp_c: p.temp } } : {}),
    history_present: {
      stability: 0.6, famine: null, epidemic: null, war: null, refugees: 0,
      mores: p.mores ?? [0, 0, 0, 0, 0, 0],
      intimates: [0, 0, 0, 0],
      ...(p.sansValeurs ? {} : { values: NOUVELLES_VALEURS.map((v) => p.valeurs?.[v] ?? 0) }),
      ancestry: { seed: p.monde ?? 42, peoples: [{ key: p.peuple ?? "peuple-a", share: 80, climate: p.climatDuPeuple ?? 12 }] },
      ...(p.extra ?? {}),
    },
  });
}

describe("les formes d'un peuple — V4-270 (§1.6)", () => {
  it("deux villes du même peuple tirent les mêmes formes ; deux peuples, rarement", () => {
    const a = cultureDuPeuple(ville({ seed: 1 }));
    const b = cultureDuPeuple(ville({ seed: 99 }));
    expect(b).toEqual(a);
    const differents = Array.from({ length: 20 }, (_, k) => JSON.stringify(cultureDuPeuple(ville({ peuple: `p${k}` })).motifs));
    expect(new Set(differents).size).toBeGreaterThan(15);
  });

  it("deux ou trois motifs, pris dans la liste fermée ; le pays froid donne plus souvent la neige ou le loup", () => {
    const froid = (climat: number) =>
      Array.from({ length: 200 }, (_, k) => cultureDuPeuple(ville({ peuple: `p${k}`, climatDuPeuple: climat })).motifs).filter((m) => m.includes("snow") || m.includes("wolf")).length;
    for (let k = 0; k < 30; k++) {
      const m = cultureDuPeuple(ville({ peuple: `p${k}` })).motifs;
      expect(m.length).toBeGreaterThanOrEqual(2);
      expect(m.length).toBeLessThanOrEqual(3);
      for (const x of m) expect(MOTIFS).toContain(x);
    }
    expect(froid(-5)).toBeGreaterThan(froid(12));
  });

  it("un peuple guerrier danse plus souvent les armes", () => {
    const armes = (warlike: number) => Array.from({ length: 200 }, (_, k) => cultureDuPeuple(ville({ peuple: `p${k}`, mores: [0, 0, 0, 0, 0, warlike] }))).filter((c) => c.arts.some((a) => a.forme === "weapon_dance")).length;
    expect(armes(9)).toBeGreaterThan(armes(-9));
  });

  it("le deuil dure de neuf jours à un an, plus longtemps là où les morts et le sang comptent ; les funérailles, un à neuf jours", () => {
    const deuil = (v: number) => Array.from({ length: 100 }, (_, k) => cultureDuPeuple(ville({ peuple: `p${k}`, valeurs: { ancestors: v, kinship: v } })).deuil.jours).reduce((s, x) => s + x, 0);
    expect(deuil(9)).toBeGreaterThan(deuil(-9));
    for (let k = 0; k < 50; k++) {
      const c = cultureDuPeuple(ville({ peuple: `p${k}` }));
      expect(c.deuil.jours).toBeGreaterThanOrEqual(9);
      expect(c.deuil.jours).toBeLessThanOrEqual(365);
      expect(c.funerailles).toBeGreaterThanOrEqual(1);
      expect(c.funerailles).toBeLessThanOrEqual(9);
    }
  });

  it("la bête interdite est la première bête des motifs", () => {
    expect(beteInterdite({ motifs: ["salt", "stag", "wolf"] })).toBe("stag");
    expect(beteInterdite({ motifs: ["salt", "moon"] })).toBeNull();
  });
});

describe("la tenue — V4-270 (§1.6)", () => {
  it("se déduit de la pudeur : le corps montré, ou couvert de la tête aux pieds", () => {
    expect(tenueDeLaVille(ville({ valeurs: { modesty: 9 }, temp: 22 })).corps).toBe("nude");
    expect(tenueDeLaVille(ville({ valeurs: { modesty: -9, decorum: 8, purity: 6 }, temp: 22 }))).toMatchObject({ corps: "head_to_toe", tete: "veiled" });
  });

  it("le froid couvre tout le monde dehors, pas à l'étuve", () => {
    const nue = ville({ valeurs: { modesty: 9 }, temp: -8 });
    expect(tenueDeLaVille(nue)).toMatchObject({ corps: "covered", matiere: "fur" });
    expect(tenueDeLaVille(nue, { dedans: true }).corps).toBe("nude");
  });

  it("la parure monte d'un cran un jour de fête, et la phrase se lit", () => {
    const v = ville({ wealth: "correcte" });
    const t = tenueDeLaVille(v);
    if (t.parure === "sober") expect(tenueDeLaVille(v, { fete: true }).parure).toBe("rich");
    expect(phraseDeLaTenue(t)).toMatch(/^On y va /);
  });
});

describe("les fêtes de l'année — V4-270 (§1.9)", () => {
  it("chaque peuple a deux à quatre fêtes de saison, datées dans le calendrier ; la nuit la plus longue au mois le plus froid", () => {
    const cal = { ...DEFAULT_CALENDAR, coldestMonth: 1 };
    for (let k = 0; k < 20; k++) {
      const fetes = fetesDeLAnnee(ville({ peuple: `p${k}` }), cal);
      const saisons = fetes.filter((f) => ["longest_night", "longest_day", "sowing", "harvest"].includes(f.genre));
      expect(saisons.length).toBeGreaterThanOrEqual(2);
      expect(saisons.length).toBeLessThanOrEqual(4);
      for (const f of fetes) if (f.jour) expect(f.jour.jour).toBeLessThanOrEqual(cal.months[f.jour.mois - 1]!.days);
      const nuit = fetes.find((f) => f.genre === "longest_night");
      if (nuit) expect(nuit.jour?.mois).toBe(1);
    }
  });

  it("les fêtes suivent les valeurs : jour des morts, jeûne, jeux, fête à l'envers, jour chômé", () => {
    const genres = (valeurs: Partial<Record<NouvelleValeur, number>>, mores?: number[]) => new Set(fetesDeLAnnee(ville({ valeurs, ...(mores ? { mores } : {}) }), DEFAULT_CALENDAR).map((f) => f.genre));
    expect(genres({ ancestors: -6 }).has("dead_day")).toBe(false);
    expect(genres({ ancestors: 2 }).has("dead_day")).toBe(true);
    expect(genres({ purity: 7 }).has("fast")).toBe(true);
    expect(genres({}, [0, 0, 0, 0, 0, 7]).has("games")).toBe(true);
    expect(genres({ craft: 7 }).has("contest")).toBe(true);
    expect(genres({ merriment: 7, rank: 7 }).has("inverted")).toBe(true);
    expect(genres({ law: 5 }).has("rest_day")).toBe(true);
    expect(genres({}).has("rest_day")).toBe(false);
  });

  it("une foi a la même fête partout où on la prie ; la ville ajoute son jour du souvenir", () => {
    const foi = { faiths: [{ id: "f1", name: "La Flamme", family: null, share: 6, status: "first", ways: [] }] };
    const a = fetesDeLAnnee(ville({ peuple: "a", extra: foi }), DEFAULT_CALENDAR).find((f) => f.genre === "faith");
    const b = fetesDeLAnnee(ville({ peuple: "b", extra: foi }), DEFAULT_CALENDAR).find((f) => f.genre === "faith");
    expect(a?.jour).toEqual(b?.jour);
    const souvenir = fetesDeLAnnee(ville({ extra: { traces: [{ key: "remembrance", since: 812, crisis: "epidemic", borrowed: false }] } }), DEFAULT_CALENDAR);
    expect(souvenir.some((f) => f.genre === "remembrance")).toBe(true);
  });

  it("chaque fête a un nom fait d'une forme et d'un motif", () => {
    expect(nomDeLaFete({ genre: "fast", motif: "salt" })).toBe("le Jeûne du Sel");
    expect(nomDeLaFete({ genre: "longest_night", motif: "lamp" })).toBe("la Nuit des Lampes");
    expect(nomDeLaFete({ genre: "dead_day", motif: "stag" })).toBe("le Jour des morts");
  });
});

describe("la fiche de singularité — V4-270 (§1.7)", () => {
  it("une ligne dont la source manque ne s'écrit pas", () => {
    const nue = singulariteDeLaVille(ville());
    expect(nue.saitFaire).toBeUndefined();
    expect(nue.dit).toBeUndefined();
    expect(nue.fete).toBeUndefined();
    expect(phrasesDeLaSingularite(nue)).toHaveLength(2);
  });

  it("une crise née ici donne un dicton, un jour du souvenir sa fête", () => {
    const s = singulariteDeLaVille(ville({ extra: { traces: [{ key: "remembrance", since: 812, crisis: "famine", borrowed: false }] } }));
    expect(s.dit?.crise).toBe("famine");
    expect(s.fete).toBe("remembrance");
    expect(phrasesDeLaSingularite(s).join(" ")).toMatch(/On y dit : « Le grenier plein/);
  });
});

describe("les portraits — V4-270 (§1.8)", () => {
  it("une ville au corps montré, qui admet la nudité, est naturiste ; une ville pudique, pudique", () => {
    expect(portraitsDe(ville({ valeurs: { modesty: 9, decorum: -6, purity: -3 }, mores: [0, 0, 0, 0, 6, 0], temp: 22 }))).toContain("naturist");
    expect(portraitsDe(ville({ valeurs: { modesty: -9, decorum: 8, purity: 5 }, mores: [0, 0, 0, 6, 0, 0], temp: 15 }))).toContain("modest");
  });

  it("au plus deux portraits ; un monde sans valeurs nouvelles n'en a aucun", () => {
    const toutHaut = Object.fromEntries(NOUVELLES_VALEURS.map((v) => [v, 9]));
    expect(portraitsDe(ville({ valeurs: toutHaut, mores: [9, 9, 9, 9, 9, 9] })).length).toBeLessThanOrEqual(2);
    expect(portraitsDe(ville({ sansValeurs: true }))).toEqual([]);
  });
});
