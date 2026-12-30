import { describe, expect, it } from "vitest";
import { chanceDEtrePris, ddDuMarcheNoir } from "../economie/marcheNoir";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import { DD_DU_DEGRE } from "./envers";
import { enversDeLaPage, enversDUn, ombreDuMarche, repressionDuMarche } from "./enversEnVille";
import { estUnCulteCache, lieuxDeCulteCaches } from "./lieuxDeCulte";
import { enversDuCommerce, estCache, lieuxDuVice, reponseSurLeVice } from "./lieuxDuVice";

/** V4-337 (`specs/societes.md` §6.10) — les morceaux existants, sous les deux réglages de monde. */
interface Essai { seed?: number; alive?: boolean; laws?: number[]; mores?: number[]; traces?: string[]; edicts?: object[]; faiths?: object[]; institutions?: string[]; population?: number }
const ville = (p: Essai = {}): SettlementBlockData =>
  zSettlementBlockData.parse({
    __v: 1, seed: p.seed ?? 1, population: p.population ?? 12_000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest", peoples: [], trades: [],
    history_present: {
      stability: 0.8, famine: null, epidemic: null, refugees: 0, war: null,
      ...(p.mores ? { mores: p.mores } : {}),
      ...(p.traces ? { traces: p.traces.map((key) => ({ key, since: 900, crisis: "revolt", borrowed: false })) } : {}),
      ...(p.edicts ? { edicts: p.edicts } : {}),
      ...(p.faiths ? { faiths: p.faiths } : {}),
      ...(p.institutions ? { society: { classes: [8, 80, 5, 4, 3], institutions: p.institutions.map((key) => ({ key, force: 10, since: 700, origin: "crisis" })) } } : {}),
      vice: { users: 0.05, weight: 0.08, laws: p.laws ?? [0, 0, 0, 0] },
      ...(p.alive ? { shadow: {} } : {}),
    },
  });
/** Personne n'y tient à la loi, et la garde regarde ailleurs. */
const LACHE: Essai = { seed: 2, mores: [5, 10, 5, -5, 0, 0], traces: ["charter", "council"], institutions: ["merchant_guild", "town_council"] };
/** Le temple et la poigne ne laissent rien passer. */
const SERREE: Essai = { mores: [-8, -10, -5, 9, 3, 3], traces: ["strong_rule", "inquisition"], institutions: ["temple_order", "faith_tribunal"] };
const FOIS = [{ id: "a", name: "La Flamme", family: null, share: 6, status: "first", ways: [] }, { id: "b", name: "Les Veilleurs", family: null, share: 4, status: "hidden", ways: [] }];

describe("au réglage simple, rien ne bouge", () => {
  it("les lieux du vice sont ceux d'avant, relevés avant ce ticket", () => {
    const noms = (seed: number) => lieuxDuVice(ville({ seed, laws: [4, 4, 1, 4] })).map((l) => l.name);
    expect(noms(1)).toEqual(["La Pipe d'argile", "Le Demi-jour", "Le Valet noir", "Le Dé pipé", "La Lanterne rose", "Le Jardin d'hiver", "La Chandelle double", "Les Poings nus"]);
    expect(noms(2)).toEqual(["Le Rideau gris", "La Lampe basse", "Le Dernier Sou", "La Roue borgne", "Le Valet noir", "Le Jardin d'hiver", "La Chandelle double", "Les Velours", "Le Fond du puits"]);
  });

  it("le DD et le risque du marché noir aussi", () => {
    const dd = [0.1, 0.5, 0.9].flatMap((repression) => [0, 0.3, 1].map((force) => ddDuMarcheNoir({ repression, force, population: 800, milieuIci: false, humeur: null })));
    expect(dd).toEqual([15, 16, 13, 18, 19, 16, 21, 22, 19]);
    expect([0.1, 0.5, 0.9].map((repression) => chanceDEtrePris({ repression, lots: 3 }))).toEqual([0.08499999999999999, 0.185, 0.285]);
  });

  it("aucun envers ne se lit, et tout ce qui est interdit se cache", () => {
    const v = ville({ ...LACHE, laws: [4, 4, 4, 4], edicts: [{ policy: "ban", family: "salt" }], faiths: FOIS });
    expect(enversDeLaPage(v)).toBeNull();
    expect(ombreDuMarche(v, 0.7)).toBeNull();
    expect(repressionDuMarche(v, 0.7)).toBe(0.7);
    expect(estCache(v, "gambling_house")).toBe(true);
    expect(estUnCulteCache(v, { foi: "Les Veilleurs" })).toBe(true);
    expect(lieuxDeCulteCaches(v)).toHaveLength(1);
  });
});

describe("au réglage vivant", () => {
  it("la garde ferme les yeux dans une part des villes libres, jamais là où l'on aime obéir ; les cinq degrés se rencontrent", () => {
    const vus = new Set<string>();
    const degres = (p: Essai) => Array.from({ length: 100 }, (_, seed) => enversDuCommerce(ville({ ...p, seed, alive: true, laws: [0, 4, 0, 0] }), 1)!.degre);
    const grandJour = (p: Essai) => {
      const d = degres(p);
      d.forEach((x) => vus.add(x));
      return d.filter((x) => x === "open_secret").length;
    };
    expect(grandJour(LACHE)).toBeGreaterThan(15);
    expect(grandJour(LACHE)).toBeLessThan(85);
    expect(grandJour({ ...LACHE, mores: [-5, -8, 0, 0, 0, 0] })).toBe(0);
    expect(grandJour(SERREE)).toBe(0);
    expect(grandJour({ ...SERREE, traces: [] })).toBe(0);
    expect([...vus].sort()).toEqual(["district", "front", "inward", "network", "open_secret"]);
  });

  it("là où la garde ferme les yeux, le tripot interdit a son enseigne et n'importe qui l'indique", () => {
    const v = ville({ ...LACHE, alive: true, laws: [0, 4, 0, 0] });
    const e = enversDuCommerce(v, 1)!;
    expect(e.degre).toBe("open_secret");
    expect(estCache(v, "gambling_house")).toBe(false);
    expect(lieuxDuVice(v).filter((l) => l.type === "gambling_house").length).toBeGreaterThan(0);
    const dit = reponseSurLeVice({ commerce: 1, lieu: { name: "Le Dé pipé", statut: 4 }, interdit: true, dit: true, degre: e.degre });
    expect(dit).toContain("la garde ferme les yeux");
    expect(dit).not.toContain("voix basse");
  });

  it("sous une garde de fer et un temple qui y tient, il n'y a plus de lieu, seulement des gens", () => {
    const simple = ville({ ...SERREE, laws: [4, 4, 4, 4] });
    const v = ville({ ...SERREE, alive: true, laws: [4, 4, 4, 4] });
    expect(lieuxDuVice(simple).length).toBeGreaterThan(0);
    for (const commerce of [0, 1, 2, 3]) expect(["network", "inward"], `${commerce}`).toContain(enversDuCommerce(v, commerce)!.degre);
    expect(lieuxDuVice(v)).toEqual([]);
    expect(estCache(v, "brothel")).toBe(true);
    expect(reponseSurLeVice({ commerce: 1, lieu: null, interdit: true, dit: true, degre: "network" })).toContain("quelqu'un y mène");
    // Ce que chacun tait, personne ne dit que cela existe.
    expect(reponseSurLeVice({ commerce: 1, lieu: null, interdit: true, dit: true, degre: "inward" })).toBe("Il n'y a pas de tripot dans cette ville.");
  });

  it("ce qui n'est pas interdit ne bouge pas", () => {
    for (let seed = 0; seed < 30; seed++) expect(lieuxDuVice(ville({ seed, alive: true, laws: [0, 1, 2, 3] }))).toEqual(lieuxDuVice(ville({ seed, laws: [0, 1, 2, 3] })));
  });

  it("le DD du marché noir est celui du degré, et le risque suit la pression", () => {
    const edicts = [{ policy: "ban", family: "salt" }];
    const base = { force: 1, population: 12_000, milieuIci: false, humeur: null };
    for (const zele of [0.1, 0.5, 0.9]) {
      const v = ville({ alive: true, edicts });
      const o = ombreDuMarche(v, zele)!;
      expect(o.pression).toBeLessThanOrEqual(zele);
      expect(repressionDuMarche(v, zele)).toBe(o.pression);
      expect(ddDuMarcheNoir({ ...base, repression: zele, degre: o.degre })).toBe(DD_DU_DEGRE[o.degre]);
    }
    expect(ddDuMarcheNoir({ ...base, repression: 1, degre: "inward" })).toBe(25);
    expect(ddDuMarcheNoir({ ...base, repression: 1, degre: "network", milieuIci: true })).toBe(14);
    // Rien d'interdit à la vente : le zèle de la garde, comme avant.
    expect(ombreDuMarche(ville({ alive: true }), 0.5)).toBeNull();
  });

  it("un culte trop serré n'a plus de lieu ; un culte toléré n'a plus à se cacher ; ses gens restent", () => {
    // La première foi, là, tiendrait à l'interdit : sans elle, personne n'y tient.
    const lache = ville({ ...LACHE, alive: true, faiths: FOIS.slice(1) });
    const serree = ville({ ...SERREE, alive: true, faiths: FOIS });
    expect(enversDUn(lache, "faith", "b")!.degre).toBe("open_secret");
    expect(estUnCulteCache(lache, { foi: "Les Veilleurs" })).toBe(false);
    expect(lieuxDeCulteCaches(serree)).toEqual([]);
    expect(estUnCulteCache(serree, { foi: "Les Veilleurs" })).toBe(true);
    const e = enversDUn(serree, "faith", "b")!;
    expect(e.reste + e.tu).toBeCloseTo(0.4);
  });

  it("la résistance cachée est l'interdit d'opposition, et se tient elle-même", () => {
    expect(enversDUn(ville({ alive: true, traces: ["hidden_resistance"] }), "dissent", "power")!.tenant).toBe("themselves");
    expect(enversDUn(ville({ alive: true, laws: [4, 0, 0, 0], institutions: ["smugglers"] }), "substance", "drugs")!.tenant).toBe("shadow_company");
  });
});
