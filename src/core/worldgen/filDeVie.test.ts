import { describe, expect, it } from "vitest";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import { conditionDe, pression } from "./condition";
import { conditionDuFil, departDuFil, estCache, filDe, saisonDeLAnnee, type VilleDuFil } from "./filDeVie";
import { zVieSuivie, type VieSuivie } from "./filDeVieEtat";

const ville = (plus: Record<string, unknown> = {}): SettlementBlockData => zSettlementBlockData.parse({ __v: 1, seed: 7, population: 4_000, zone: "ville", wealth: "correcte", biome: "grassland", ...plus });
const DEPUIS = 4_000;
const CALME: VilleDuFil = { ville: ville(), maux: [] };
const DISETTE: VilleDuFil = { ville: ville(), maux: [["famine", DEPUIS + 1, DEPUIS + 6]] };
const graines = Array.from({ length: 400 }, (_, i) => i + 1);

function vie(seed: number, metier: string, plus: Partial<VieSuivie> = {}): VieSuivie {
  const c = conditionDe({ seed, archetype: metier }, ville());
  const depart = departDuFil(c, metier);
  return zVieSuivie.parse({ id: `p-${seed}`, nom: "Odile", ville: "v", seed, age: 35, adulte: 18, vie: 90, depuis: DEPUIS, depart, ordinaire: { bourse: depart.bourse, toit: depart.toit, travail: depart.travail }, gestes: [], faits: [], ...plus });
}
/** Une aubergiste qui a juste assez, locataire, en place. */
const ODILE = (seed: number, plus: Partial<VieSuivie> = {}): VieSuivie => {
  const v = vie(seed, "personnel_de_lieu");
  const depart = { ...v.depart, bourse: 2, dette: 0, toit: "rent" as const, travail: "steady" as const, faim: false };
  return { ...v, depart, ordinaire: { bourse: 2, toit: "rent", travail: "steady" }, ...plus };
};
const psyche = (wealth_honor: number, jamais: string[] = []) => ({ poles: {}, valeurs: { wealth_honor, individual_collective: wealth_honor }, jamais });

describe("le fil de vie (V4-274)", () => {
  it("même personne, mêmes saisons : même vie ; et la suite ne réécrit pas le début", () => {
    for (const seed of graines.slice(0, 60)) {
      const v = vie(seed, "artisan");
      const long = filDe(v, DEPUIS + 40, DISETTE);
      expect(filDe(v, DEPUIS + 40, DISETTE)).toEqual(long);
      expect(filDe(v, DEPUIS + 12, DISETTE).faits).toEqual(long.faits.filter((f) => f.saison <= DEPUIS + 12));
    }
  });

  it("repartir du dernier état dit rend la même vie", () => {
    for (const seed of graines.slice(0, 60)) {
      const v = vie(seed, "artisan");
      const mi = filDe(v, DEPUIS + 9, DISETTE);
      const reprise = { ...v, depuis: DEPUIS + 9, age: 35 + 9 / 4, depart: mi.etat } as VieSuivie;
      const faits = filDe(v, DEPUIS + 30, DISETTE).faits.filter((f) => f.saison > DEPUIS + 9);
      expect(filDe(reprise, DEPUIS + 30, DISETTE).faits).toEqual(faits);
    }
  });

  it("la saison de la rencontre, personne n'a bougé", () => {
    for (const seed of graines.slice(0, 60)) expect(filDe(vie(seed, "journalier"), DEPUIS, DISETTE)).toEqual({ etat: vie(seed, "journalier").depart, faits: [], aidee: false });
  });

  it("volée de tout, elle perd son toit en deux saisons au plus", () => {
    for (const seed of graines) {
      const f = filDe(ODILE(seed, { gestes: [[DEPUIS, "robbed", 3]] }), DEPUIS + 2, CALME);
      const pire = [1, 2].map((k) => filDe(ODILE(seed, { gestes: [[DEPUIS, "robbed", 3]] }), DEPUIS + k, CALME).etat);
      expect(pire.some((e) => e.toit !== "rent" || e.absente !== null), String(seed)).toBe(true);
      expect(pire[0]!.bourse).toBeLessThan(2);
    }
  });

  it("dans la même gêne, deux psychés ont deux conduites", () => {
    const conduites = (valeur: number) => {
      const n: Record<string, number> = {};
      for (const seed of graines) for (const f of filDe(ODILE(seed, { psyche: psyche(valeur), gestes: [[DEPUIS, "robbed", 3]] }), DEPUIS + 6, DISETTE).faits) n[f.quoi] = (n[f.quoi] ?? 0) + 1;
      return n;
    };
    const [honneur, richesse] = [conduites(80), conduites(-80)];
    expect(honneur.steal ?? 0).toBe(0);
    expect(honneur.take_bribe ?? 0).toBeLessThan((richesse.take_bribe ?? 0) / 4);
    expect(richesse.steal ?? 0).toBeGreaterThan(10);
  });

  it("une ligne rouge ne cède jamais", () => {
    for (const seed of graines) {
      const f = filDe(ODILE(seed, { psyche: psyche(-80, ["borrow", "steal", "take_bribe"]), gestes: [[DEPUIS, "robbed", 3]] }), DEPUIS + 8, DISETTE);
      expect(f.faits.some((x) => ["borrow", "steal", "take_bribe"].includes(x.quoi))).toBe(false);
    }
  });

  it("aidée, elle remonte, et s'en souvient", () => {
    const vole: VieSuivie["gestes"] = [[DEPUIS, "robbed", 3]];
    let [mieux, pire] = [0, 0];
    for (const seed of graines) {
      const seule = filDe(ODILE(seed, { gestes: vole }), DEPUIS + 3, CALME);
      const aidee = filDe(ODILE(seed, { gestes: [...vole, [DEPUIS + 2, "given", 3]] }), DEPUIS + 3, CALME);
      expect(aidee.aidee).toBe(true);
      const p = (e: typeof seule) => pression(conditionDuFil(conditionDe({ seed, archetype: null }, ville()), e.etat));
      if (p(aidee) < p(seule)) mieux++;
      if (p(aidee) > p(seule)) pire++;
    }
    expect(mieux).toBeGreaterThan(10 * Math.max(1, pire));
  });

  it("personne de mineur ni d'âge inconnu ne s'unit, n'a d'enfant ou ne se vend", () => {
    for (const seed of graines) for (const plus of [{ age: 14 }, { age: undefined }]) {
      const f = filDe(vie(seed, "journalier", plus), DEPUIS + 12, DISETTE);
      expect(f.faits.some((x) => ["wedding", "birth", "sell_self"].includes(x.quoi))).toBe(false);
    }
  });

  it("dix ans de calme laissent presque tout le monde debout ; une disette en jette, puis beaucoup remontent", () => {
    const gens = graines.map((seed) => vie(seed, ["artisan", "personnel_de_lieu", "journalier", "garde", "marchand_etabli"][seed % 5]!));
    const part = (a: VilleDuFil, s: number, f: (e: ReturnType<typeof filDe>["etat"], v: VieSuivie) => boolean) => gens.filter((v) => f(filDe(v, DEPUIS + s, a).etat, v)).length / gens.length;
    const bas = (e: { bourse: number }, v: VieSuivie) => e.bourse < v.ordinaire.bourse;
    expect(part(CALME, 40, (e) => e.sante === "dead")).toBeLessThan(0.06);
    expect(part(CALME, 40, bas)).toBeLessThan(0.12);
    expect(part(CALME, 40, (e) => e.unie)).toBeGreaterThan(0.2);
    const pendant = part(DISETTE, 6, bas);
    expect(pendant).toBeGreaterThan(0.25);
    expect(part(DISETTE, 16, bas)).toBeLessThan(pendant / 2);
    expect(part(DISETTE, 16, (e) => e.sante === "dead")).toBeLessThan(0.12);
  });

  it("ce qu'elle cache ne se dit pas, et l'hiver est la dernière saison", () => {
    expect(["borrow", "take_bribe", "inform"].every((quoi) => estCache({ quoi: quoi as "borrow" }))).toBe(true);
    expect(estCache({ quoi: "ruin" })).toBe(false);
    expect(saisonDeLAnnee(4 * 1000 + 3)).toBe(3);
  });
});
