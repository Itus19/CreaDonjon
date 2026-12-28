import { describe, expect, it } from "vitest";
import ruleset from "@/data/srd/srd-2024.json";
import { estimationDe, goutsDeLObjet, ddDeLEstimation } from "../economie/connaisseurs";
import type { InventoryBlockData } from "../schemas/blocks/inventory";
import { compositionDeRencontre } from "../voyage/rencontre";
import { climateOf, DEFAULT_WORLD_CLIMATE } from "../weather/climate";
import type { Biome } from "../worldgen/biomes";
import { betesDeLaRoute, especeDeBete, familleDeLEspece } from "./betes";
import { BETES_ALTEREES, estAlteree, restesDeLaBete, signeDeLaBete, valeurDesRestes, type TerreDesBetes } from "./betesAlterees";
import { RESERVE_FAMILIES, type ReserveFamily } from "./catalogue";
import type { Contree, NiveauDeReserve } from "./reserve";
import type { NiveauDEmpreinte } from "./teintes";
import { ajouterDesRestes, apresLaMise, betePistee, depecer, phraseDuDepecage } from "./traque";

/** V4-100 — les bêtes altérées par la magie. */
const contree = (biome: Biome, relief: Contree["relief"] = []): Contree => ({ id: "s1", biome, relief, population: 0, climat: climateOf({ biome }, DEFAULT_WORLD_CLIMATE), graineMeteo: 9, perteDeLAnnee: 0 });
const niveaux = Object.fromEntries(RESERVE_FAMILIES.map((f) => [f, "ordinaire"])) as Record<ReserveFamily, NiveauDeReserve>;
/** Un budget large : seule l'empreinte joue. */
const TABLE = [{ level: 5, low: 500, moderate: 750, high: 1100 }];
const surgit = (terre: TerreDesBetes, seed: number, biome: Biome = "temperate_deciduous_forest") =>
  compositionDeRencontre({ genre: "bete", betes: betesDeLaRoute(contree(biome, ["hill"]), terre), terre: terre.niveau, levels: [5], danger: "normal", seed, table: TABLE })[0];
const formes = BETES_ALTEREES.forms.flatMap((f) => [...f.altered, ...Object.values(f.tints ?? {})]);

describe("les bêtes altérées", () => {
  it("chaque forme est une fiche du SRD, avec son butin", () => {
    const srd = new Set(ruleset.Monsters.map((m) => m.index));
    for (const f of formes) {
      expect(especeDeBete(f)?.srd, f).toBe(f);
      expect(srd.has(f), f).toBe(true);
      expect(restesDeLaBete(f), f).not.toBeNull();
      expect(valeurDesRestes({ kind: "bone", species: f })?.valeurCp, f).toBeGreaterThan(0);
    }
    expect(BETES_ALTEREES.remains.map((r) => r.key).sort()).toEqual([...formes].sort());
  });

  it("sur mille rencontres, leur part croît avec l'empreinte (graine fixe)", () => {
    const part = (niveau: NiveauDEmpreinte) => {
      let n = 0;
      for (let seed = 0; seed < 1000; seed++) if (surgit({ niveau, teinte: niveau === "none" ? null : "fire" }, seed)?.alteree) n++;
      return n;
    };
    const [nulle, faible, nette, forte] = [part("none"), part("faint"), part("marked"), part("strong")];
    expect(nulle).toBeGreaterThan(0);
    expect(nulle).toBeLessThan(100);
    expect(faible).toBeGreaterThan(nulle);
    expect(nette).toBeGreaterThan(faible);
    expect(forte).toBeGreaterThan(nette);
    expect(forte).toBeGreaterThan(550);
  });

  it("un loup altéré est un loup arctique sous une terre de froid, un worg sous une terre d'ombre", () => {
    const loups = (teinte: "cold" | "shadow" | "fire") => betesDeLaRoute(contree("temperate_deciduous_forest", ["hill"]), { niveau: "strong", teinte }).map((b) => b.key).filter((k) => ["dire-wolf", "winter-wolf", "worg"].includes(k));
    expect(loups("cold")).toEqual(["winter-wolf"]);
    expect(loups("shadow")).toEqual(["worg"]);
    expect(loups("fire")).toEqual(["dire-wolf"]);
  });

  it("le budget de la rencontre garde la main", () => {
    for (let seed = 0; seed < 200; seed++) {
      const b = compositionDeRencontre({ genre: "bete", betes: betesDeLaRoute(contree("taiga"), { niveau: "strong", teinte: "cold" }), terre: "strong", levels: [1], danger: "perilous", seed, table: [{ level: 1, low: 50, moderate: 75, high: 100 }] });
      expect(b.reduce((s, x) => s + x.xp, 0)).toBeLessThanOrEqual(100);
    }
  });

  it("elle porte la marque de sa terre", () => {
    const b = betesDeLaRoute(contree("tundra"), { niveau: "strong", teinte: "cold" }).find((x) => x.key === "winter-wolf");
    expect(b?.alteree).toBe(signeDeLaBete("cold"));
    expect(b?.alteree).toContain("givre");
  });

  it("qui suit un loup peut trouver un loup sanguinaire, jamais au-dessus de sa mesure", () => {
    const terre: TerreDesBetes = { niveau: "strong", teinte: "cold" };
    const vues = (pxMax: number, t?: TerreDesBetes) => new Set(Array.from({ length: 200 }, (_, jour) => betePistee(contree("taiga"), jour, niveaux, ["wolf"], pxMax, t)?.key));
    expect(vues(1000, terre)).toEqual(new Set(["wolf", "winter-wolf"]));
    expect(vues(100, terre)).toEqual(new Set(["wolf"]));
    const gros = Array.from({ length: 300 }, (_, jour) => betePistee(contree("temperate_rainforest"), jour, niveaux, [], 1000, terre)!);
    expect(gros.some((a) => estAlteree(a.key))).toBe(true);
    expect(gros.some((a) => !estAlteree(a.key))).toBe(true);
  });
});

describe("ce qu'elle laisse", () => {
  const mise = () => apresLaMise({ betes: { contree: "s1", joursParAn: 365, creatures: [{ entityId: "e", espece: "winter-wolf" }] }, mortes: new Set(["e"]), prelevements: [], carcasses: [], jour: 10, locationId: "bois" });
  const p = { locationId: "bois", jour: 10, phrase: "Je dépèce la bête" };

  it("sa mort pèse sur les prédateurs, et sa peau givrée se prend au dépeçage", () => {
    expect(familleDeLEspece(especeDeBete("winter-wolf")!)).toBe("predators");
    const { prelevements, carcasses } = mise();
    expect(prelevements[0]?.famille).toBe("predators");
    const d = depecer(carcasses, { ...p, placeLb: null })!;
    expect(d.restes?.key).toBe("winter-wolf");
    expect(d.carcasses).toEqual([]);
    expect(phraseDuDepecage(d)).toContain("peau givrée");
    const vide: InventoryBlockData = { items: [], containers: [], currency: {} } as unknown as InventoryBlockData;
    const sac = ajouterDesRestes(ajouterDesRestes(vide, d.restes!, "a"), d.restes!, "b");
    expect(sac.items).toMatchObject([{ id: "a", qty: 2, remains: { kind: "hide", species: "winter-wolf" } }]);
  });

  it("trop lourde, elle reste sur la carcasse", () => {
    const d = depecer(mise().carcasses, { ...p, placeLb: 1 })!;
    expect(d.restes).toBeNull();
    expect(d.carcasses).toHaveLength(1);
    expect(depecer(d.carcasses, { ...p, placeLb: 100 })?.restes?.key).toBe("winter-wolf");
  });

  it("elle parle à qui aime les restes de bêtes, au prix que dit sa fiche", () => {
    const o = { rarete: null, categorie: null, consommable: false, reste: valeurDesRestes({ kind: "hide", species: "winter-wolf" })! };
    expect(estimationDe(o)).toBe(3500);
    expect(ddDeLEstimation(o)).toBe(13);
    expect(goutsDeLObjet(o)).toEqual(["fossils"]);
  });
});
