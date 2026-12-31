import { describe, expect, it } from "vitest";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import { MONDE_ESSAI } from "./history/mondeEssai";
import { runSimulation } from "./history/sim/pas";
import { stepMoeurs, travailMoeurs, valuesAuRang, moresAuRang } from "./history/sim/moeurs";
import { usagesDeLIntime } from "./intime";
import { CLES_DE_PRATIQUES, CRANS, PRATIQUES, rangDeCran, reprobation } from "./coutumes";
import { jugementDeLaPratique, jugementsDeLaVille, maniereDue } from "./jugementDesCoutumes";
import { delitsDeLaVille, loiDeLaVille, phraseDesPeines } from "./loi";
import { NOUVELLES_VALEURS, type NouvelleValeur } from "./valeurs";

/** Une ville aux valeurs données (en dixièmes), les autres à zéro ; `sansValeurs` : un monde plus ancien. */
function ville(p: { valeurs?: Partial<Record<NouvelleValeur, number>>; mores?: number[]; sansValeurs?: boolean; seed?: number; biome?: string; temp?: number } = {}): SettlementBlockData {
  return zSettlementBlockData.parse({
    __v: 1,
    seed: p.seed ?? 7,
    population: 5_000,
    zone: "bourg",
    wealth: "correcte",
    biome: p.biome ?? "temperate_deciduous_forest",
    ...(p.temp !== undefined ? { climate: { mean_temp_c: p.temp } } : {}),
    history_present: {
      stability: 0.6, famine: null, epidemic: null, war: null, refugees: 0,
      mores: p.mores ?? [0, 0, 0, 0, 0, 0],
      intimates: [0, 0, 0, 0],
      ...(p.sansValeurs ? {} : { values: NOUVELLES_VALEURS.map((v) => p.valeurs?.[v] ?? 0) }),
    },
  });
}

const PUDIQUE = { modesty: -9, decorum: 7, purity: 5 };
const NUE = { modesty: 9, decorum: -6, purity: -3 };

describe("les pratiques et leur jugement gradué — V4-270 (§1.3, §1.4)", () => {
  it("cinquante-cinq pratiques en sept familles, chacune jugée sur l'un des sept crans qu'elle permet", () => {
    expect(CLES_DE_PRATIQUES).toHaveLength(55);
    expect(new Set(CLES_DE_PRATIQUES.map((k) => PRATIQUES[k].famille)).size).toBe(7);
    const v = ville({ valeurs: PUDIQUE });
    for (const p of CLES_DE_PRATIQUES) expect(CRANS).toContain(jugementDeLaPratique(p, v));
  });

  it("V4-387 : la limite des naissances fait admettre les remèdes, la prime les fait rejeter ; l'abandon est fui, sauf où la loi y pousse", () => {
    const rang = (p: "prevent_birth" | "end_pregnancy" | "abandon_child", traces: string[], valeurs = {}) => {
      const v = ville({ valeurs });
      return rangDeCran(jugementDeLaPratique(p, { ...v, history_present: { ...v.history_present!, traces: traces.map((key) => ({ key })) } } as unknown as SettlementBlockData));
    };
    for (const p of ["prevent_birth", "end_pregnancy"] as const) {
      expect(rang(p, ["birth_law"])).toBeLessThan(rang(p, []));
      expect(rang(p, ["birth_reward"])).toBeGreaterThanOrEqual(rang(p, []));
      expect(rang(p, [], { kinship: 9, freedom: -9 })).toBeGreaterThan(rang(p, [], { kinship: -9, freedom: 9 }));
    }
    expect(rang("abandon_child", [])).toBeGreaterThanOrEqual(rangDeCran("shunned"));
    expect(rang("abandon_child", ["birth_law"])).toBeLessThan(rang("abandon_child", []));
  });

  it("une ville pudique punit la nudité en pleine rue, une ville au corps montré l'admet ; le bain nu y est même dû", () => {
    for (let seed = 0; seed < 30; seed++) {
      expect(rangDeCran(jugementDeLaPratique("public_nudity", ville({ valeurs: PUDIQUE, mores: [0, 0, 0, 6, 0, 0], seed })))).toBeGreaterThanOrEqual(rangDeCran("punished"));
      expect(rangDeCran(jugementDeLaPratique("public_nudity", ville({ valeurs: NUE, seed })))).toBeLessThanOrEqual(rangDeCran("private"));
    }
    expect(jugementDeLaPratique("nude_bathing", ville({ valeurs: { ...NUE, purity: 8 } }))).toBe("due");
  });

  it("s'unir hors de son peuple : admis chez qui s'ouvre, mal vu chez qui se ferme et tient au pur (V4-328)", () => {
    const ouverte = jugementDeLaPratique("wed_outsider", ville({ valeurs: { purity: -5, kinship: -5 }, mores: [0, 0, 8, 0, 0, 0] }));
    const fermee = jugementDeLaPratique("wed_outsider", ville({ valeurs: { purity: 6, kinship: 6 }, mores: [0, 0, -8, 0, 0, 0] }));
    expect(ouverte).toBe("accepted");
    expect(rangDeCran(fermee)).toBeGreaterThanOrEqual(rangDeCran("frowned"));
  });

  it("le froid couvre tout le monde : la même ville au corps montré juge la nudité plus durement par grand froid", () => {
    expect(reprobation("public_nudity", ville({ valeurs: NUE, temp: -10 }))).toBeGreaterThan(reprobation("public_nudity", ville({ valeurs: NUE, temp: 20 })));
  });

  it("l'arbre vif ne pèse que chez qui ménage beaucoup la terre", () => {
    expect(reprobation("fell_tree", ville({ valeurs: { nature: 5 } }))).toBeCloseTo(reprobation("fell_tree", ville({ valeurs: { nature: -5 } })), 9);
    expect(rangDeCran(jugementDeLaPratique("fell_tree", ville({ valeurs: { nature: 10 } })))).toBeGreaterThanOrEqual(rangDeCran("shunned"));
  });

  it("les pratiques que la loi juge déjà se lisent sur la loi, jamais deux calculs", () => {
    const v = ville({ valeurs: PUDIQUE });
    const loi = loiDeLaVille(v);
    expect(jugementDeLaPratique("kill_kin", v)).toBe("punished");
    expect(jugementDeLaPratique("blaspheme", v, loi)).toBe(loi.peines.sacrilege === "tolerated" ? "frowned" : "punished");
    const libre = ville({ mores: [0, 9, 0, -9, 0, 0] });
    expect(loiDeLaVille(libre).peines.public_magic === "tolerated" ? jugementDeLaPratique("magic_in_public", libre) : "accepted").toBe("accepted");
    expect(jugementDeLaPratique("steal", v, loi)).toBe("punished");
  });

  it("chaque peuple tient une manière de traiter ses morts pour due ; les autres ne le sont pas", () => {
    for (let seed = 0; seed < 20; seed++) {
      const v = ville({ seed });
      const due = maniereDue(v);
      expect(jugementDeLaPratique(due, v)).toBe("due");
      for (const m of ["bury", "burn", "expose", "keep_home"] as const) if (m !== due) expect(jugementDeLaPratique(m, v)).not.toBe("due");
    }
    // Pas de bûcher sans bois : sur cent villes du désert, on brûle bien moins souvent qu'en forêt.
    const brule = (biome: string) => Array.from({ length: 200 }, (_, seed) => maniereDue(ville({ seed, biome }))).filter((m) => m === "burn").length;
    expect(brule("hot_desert")).toBeLessThan(brule("temperate_deciduous_forest"));
  });

  it("la pudeur de l'intime se lit sur la valeur quand elle existe, et comme avant sinon", () => {
    expect(usagesDeLIntime(ville({ valeurs: PUDIQUE }).history_present)!.modesty).toBe("strict");
    expect(usagesDeLIntime(ville({ valeurs: NUE }).history_present)!.modesty).toBe("open");
    expect(usagesDeLIntime(ville({ sansValeurs: true }).history_present)!.modesty).toBe("reserved");
  });
});

describe("les cinq délits de coutume — V4-270 (§1.4)", () => {
  it("l'indécence n'existe que là où la nudité en pleine rue est punie ; ailleurs, la page ne la montre pas", () => {
    const pudique = loiDeLaVille(ville({ valeurs: PUDIQUE, mores: [0, 0, 0, 6, 0, 0] }));
    const nue = loiDeLaVille(ville({ valeurs: NUE }));
    expect(pudique.peines.indecency).not.toBe("tolerated");
    expect(delitsDeLaVille(pudique)).toContain("indecency");
    expect(nue.peines.indecency).toBe("tolerated");
    expect(delitsDeLaVille(nue)).not.toContain("indecency");
    expect(phraseDesPeines(nue.peines)).not.toMatch(/indécence/);
  });

  it("un monde sans valeurs nouvelles n'a aucun délit de coutume : la loi est celle d'avant", () => {
    const loi = loiDeLaVille(ville({ sansValeurs: true, mores: [0, -9, 0, 9, 0, 0] }));
    for (const d of ["indecency", "perjury", "forbidden_fare", "outrage_to_dead", "breach_of_hospitality"] as const) expect(loi.peines[d]).toBe("tolerated");
    expect(delitsDeLaVille(loi)).toHaveLength(9);
  });

  it("l'impensable prend la peine la plus lourde que la ville connaisse", () => {
    const loi = loiDeLaVille(ville({ valeurs: { oath: 10, kinship: 8 }, mores: [0, -5, 0, 9, 8, 0] }));
    expect(["jail", "banishment", "death"]).toContain(loi.peines.breach_of_hospitality);
  });
});

describe("deux peuples partis des mêmes valeurs, séparés mille ans — V4-270 (critère)", () => {
  it("n'ont plus les mêmes coutumes", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 10 });
    const state = structuredClone(sim.state);
    state.startYear = state.year;
    // Tout le monde part des mêmes valeurs, et deux villes éloignées vivent mille ans chacune de son côté.
    const m = state.moeurs!;
    for (let i = 0; i < sim.monde.siteIds.length; i++) for (let a = 0; a < NOUVELLES_VALEURS.length; a++) m.valeurs![i * NOUVELLES_VALEURS.length + a] = 0;
    state.politique.maitre.fill(-1);
    const t = travailMoeurs(sim.monde, state);
    for (let y = state.year; y < state.year + 1_000; y++) stepMoeurs(state, y, 100_003 + y, sim.monde, t);
    const loin = sim.monde.siteIds.length - 1;
    const page = (i: number) => ville({ mores: moresAuRang(m.villes, i), valeurs: Object.fromEntries(NOUVELLES_VALEURS.map((v, a) => [v, valuesAuRang(m.valeurs!, i)[a]])) });
    const a = jugementsDeLaVille(page(0));
    const b = jugementsDeLaVille(page(loin));
    const differentes = CLES_DE_PRATIQUES.filter((p) => a[p] !== b[p]);
    expect(differentes.length).toBeGreaterThan(0);
  });
});

describe("la vérité contrainte juge la torture plus durement (V4-344, §8.7)", () => {
  it("+0,2 de réprobation, là où la magie est courante au réglage vivant", () => {
    const v = ville();
    const avec = { ...v, history_present: { ...v.history_present!, magic: "known" as const, knowledge: 1 as const } };
    const sans = { ...v, history_present: { ...v.history_present!, magic: "known" as const } };
    expect(reprobation("torture_truth", avec) - reprobation("torture_truth", sans)).toBeCloseTo(0.2, 6);
    expect(reprobation("raise_dead", avec)).toBe(reprobation("raise_dead", sans));
  });
});
