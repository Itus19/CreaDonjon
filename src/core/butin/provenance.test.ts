import { describe, expect, it } from "vitest";
import { SeededRng } from "../dice/rng";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import { DOMAINES, type Domaine } from "../worldgen/doctrineFaits";
import { PROPRIETES } from "./proprietes";
import { auPoids, faitsDeLaVille, penchantPour, provenanceDe, tirerUnArtisan, tirerUnEnchanteur, tirerUneFacture, tirerUneMatiere, type FaitsDOrigine } from "./provenance";
import { FACTURES } from "./recette";

const ville = (p: Partial<SettlementBlockData> = {}) => zSettlementBlockData.parse({ __v: 1, seed: 1, population: 5_000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest", ...p });
const VIDE = { stability: null, famine: null, epidemic: null, refugees: 0, war: null };
const faits = (f: Partial<FaitsDOrigine> = {}): FaitsDOrigine => ({ ...faitsDeLaVille(ville()), denrees: () => 0, ...f });
const mille = <T,>(f: (rng: SeededRng) => T): T[] => Array.from({ length: 1000 }, (_, i) => f(new SeededRng(i * 7919 + 13)));

describe("d'où vient un objet (V4-403)", () => {
  it("une ville sans fer donne plus de bronze et d'os qu'une ville qui en produit", () => {
    const compte = (fer: number) => {
      const p = provenanceDe(faits({ denrees: (d) => (d === "iron" ? fer : 0) }));
      return mille((rng) => tirerUneMatiere(p, "longsword", 8, rng).key).filter((k) => k === "bronze" || k === "bone").length;
    };
    expect(compte(-2)).toBeGreaterThan(300);
    expect(compte(-2)).toBeGreaterThan(4 * compte(1));
  });

  it("sans l'abondance du monde, le biome dit ce qu'on trouve", () => {
    expect(faitsDeLaVille(ville({ biome: "tropical_rainforest" })).denrees("iron")).toBe(-2);
    expect(faitsDeLaVille(ville(), () => 1).denrees("iron")).toBe(1);
  });

  it("une capitale avec une école et des corps de métiers fait de plus belles factures qu'un hameau, sur mille tirages", () => {
    const institutions = [{ cle: "school", depuis: 900 }, { cle: "craft_guilds", depuis: 900 }] as const;
    const moyenne = (f: FaitsDOrigine) => {
      const p = provenanceDe(f);
      return mille((rng) => FACTURES.indexOf(tirerUneFacture(tirerUnArtisan(p, rng), rng))).reduce((a, b) => a + b, 0) / 1000;
    };
    const capitale = moyenne(faits({ population: 60_000, richesse: 1, institutions }));
    const hameau = moyenne(faits({ population: 200, richesse: -1 }));
    expect(capitale - hameau).toBeGreaterThan(1);
  });

  it("là où la magie est absente, aucun objet enchanté ne sort, même avec une école ; plus elle est commune, plus il en sort", () => {
    const enchantes = (magie: FaitsDOrigine["magie"]) => {
      const p = provenanceDe(faits({ magie, savoirs: [{ cle: "magic_school", depuis: 1 }] }));
      return mille((rng) => tirerUnEnchanteur(p, rng)).filter((n) => n !== null).length;
    };
    expect(enchantes("absent")).toBe(0);
    expect(enchantes("rare")).toBeGreaterThan(0);
    expect(enchantes("everywhere")).toBeGreaterThan(2 * enchantes("known"));
  });

  it("une foi du Soleil pose plus souvent la Lumière et le Feu", () => {
    const part = (domaine: Domaine) => {
      const p = provenanceDe(faits({ domaines: [{ domaine, part: 0.8 }] }));
      const elements = mille((rng) => auPoids(PROPRIETES.map((x) => [x, penchantPour(p, x)] as const), rng)!.element);
      return elements.filter((e) => e === "light" || e === "fire").length;
    };
    expect(part("sun")).toBeGreaterThan(1.8 * part("sea"));
  });

  it("lit les fois au grand jour, et tait celle qu'on cache", () => {
    const doctrine = (d: Domaine) => ({ seed: 1, root: "r", form: 0, gods: [["Aube", DOMAINES.indexOf(d)]], people: null, born: null, inherited: [], values: Array(28).fill(0), world: Array(28).fill(0) });
    const foi = (d: Domaine, status: string) => ({ id: d, name: d, family: null, share: 5, status, ways: [], doctrine: doctrine(d) });
    const s = zSettlementBlockData.safeParse({ ...ville(), history_present: { ...VIDE, faiths: [foi("sun", "first"), foi("dead", "hidden")] } });
    expect(s.error?.issues ?? []).toEqual([]);
    expect(faitsDeLaVille(s.data!).domaines).toEqual([{ domaine: "sun", part: 0.5 }]);
  });

  it("un savoir plus jeune que l'objet n'y est pour rien", () => {
    const f = faits({ savoirs: [{ cle: "fine_metal", depuis: 1100 }], institutions: [{ cle: "craft_guilds", depuis: 1100 }], terre: { sacree: true, depuis: 1100 } });
    const [avant, apres] = [provenanceDe(f, 900), provenanceDe(f, 1200)];
    expect(apres.niveau).toBe(avant.niveau + 2);
    expect(apres.matieres.get("steel")).toBeGreaterThan(avant.matieres.get("steel")!);
    expect(avant.elements.light).toBe(1);
    expect(apres.elements.light).toBeGreaterThan(1);
  });

  it("un artisan ne travaille que ce qu'il sait travailler, et la même graine refait la même pièce", () => {
    const p = provenanceDe(faits());
    expect(new Set(mille((rng) => tirerUneMatiere(p, "longsword", 1, rng).key))).toEqual(new Set(["bone"]));
    expect(tirerUneMatiere(p, "padded-armor", 1, new SeededRng(3)).key).toBe("cloth");
    expect(tirerUneMatiere(p, "longsword", 12, new SeededRng(5))).toBe(tirerUneMatiere(p, "longsword", 12, new SeededRng(5)));
  });
});
