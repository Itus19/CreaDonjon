import { describe, expect, it } from "vitest";
import { NOURRITURE_QUOTA_KG } from "../rules/survival";
import { apportDeCueillette } from "../voyage/cueillette";
import { BIOMES, type Biome } from "../worldgen/biomes";
import type { WorldSite } from "../worldgen/world";
import { ABUNDANCE, PLANTS, type ReserveFamily } from "./catalogue";
import { ddDeRecolte, especesDuJour, especesPossibles, mangerSurPlace, nomVu, phraseDeRecolte, recolter, terrainDeLaContree } from "./recolte";
import { contreeDuSite, noterUnPrelevement, periodeDe, pressionDeLaContree, prisesDuJour, type Contree, type DateDeNature } from "./reserve";
import type { PrelevementGarde } from "./memoire";

const AN = 365;
const date = (jourDeLAnnee: number): DateDeNature => ({ jour: AN + jourDeLAnnee, phase: jourDeLAnnee / AN, joursParAn: AN });
const ETE = date(182);
const HIVER = date(2);

const site = (biome: Biome, seed = 7): WorldSite => ({
  id: `s-${biome}`, name: biome, stateId: null, cultureId: null, notable: false,
  settlement: { __v: 1, seed, population: 100, zone: "bourg", wealth: "correcte", biome, peoples: [], trades: [] },
});
const contree = (biome: Biome, seed?: number): Contree => contreeDuSite(site(biome, seed));
const taiga = contree("taiga");
const APPORT = apportDeCueillette(5, 4, 2);

const heure = (c: Contree, d: DateDeNature, famille: ReserveFamily, gardes: PrelevementGarde[] = [], total = 30) =>
  recolter({ contree: c, date: d, terrain: terrainDeLaContree(c), visee: famille, pression: pressionDeLaContree(gardes, c.id, d), dejaPris: (f) => prisesDuJour(gardes, c.id, f, d.jour), total, apport: APPORT });

describe("V4-76 — une heure de récolte", () => {
  it("rend des baies de la taïga l'été, et rien l'hiver", () => {
    const ete = heure(taiga, ETE, "fruits")!;
    expect(ete.trouvailles.length).toBeGreaterThan(0);
    for (const t of ete.trouvailles) {
      const plante = PLANTS.find((p) => p.key === t.key)!;
      expect(plante.wild!.biomes).toContain("taiga");
      expect(plante.wild!.family).toBe("fruits");
    }
    expect(heure(taiga, HIVER, "fruits")).toBeNull();
  });

  it("au même endroit le même jour, retrouve les mêmes espèces et en rapporte moins", () => {
    for (const famille of ["fruits", "small_game", "herbs", "wood"] as const) {
      const une = heure(taiga, ETE, famille)!;
      const gardes = noterUnPrelevement([], { contree: taiga.id, famille, quantite: 1, date: ETE });
      const deux = heure(taiga, ETE, famille, gardes)!;
      expect(deux.trouvailles.map((t) => t.key)).toEqual(une.trouvailles.map((t) => t.key));
      const portions = (r: typeof une) => r.trouvailles.reduce((s, t) => s + t.portions, 0);
      expect(portions(deux)).toBeLessThan(portions(une));
    }
  });

  it("change d'espèces d'un jour à l'autre et d'une partie à l'autre", () => {
    const suite = (c: Contree) => Array.from({ length: 30 }, (_, i) => especesDuJour(c, date(170 + i), "herbs").map((e) => e.key).join("+"));
    expect(new Set(suite(taiga)).size).toBeGreaterThan(3);
    expect(suite(taiga)).not.toEqual(suite(contree("taiga", 8)));
  });

  it("un lieu vide et un jet raté donnent la même phrase, qui ne dit ni jet ni DD", () => {
    const vide = heure(taiga, HIVER, "fruits", [], 30);
    const rate = heure(taiga, ETE, "fruits", [], 1);
    expect(vide).toBeNull();
    expect(rate).toBeNull();
    const phrase = (total: number) => phraseDeRecolte({ visee: "fruits", total, trouvailles: [], eauL: 0 });
    expect(phrase(30)).toBe(phrase(1));
    expect(phrase(30)).toContain("tu n'as rien trouvé");
    expect(phrase(30)).not.toMatch(/\d/);
  });

  it("part du DD du terrain, moins 2 par cran d'abondance, plus 2 par cran de rareté", () => {
    expect((["rare", "ordinaire", "abondant", "foisonnant"] as const).map((n) => ddDeRecolte("forest", n))).toEqual([12, 10, 8, 6]);
    expect(ddDeRecolte("mountain", "ordinaire")).toBe(20);
  });

  it("« de quoi manger » prend une famille qui nourrit, dans chaque biome habité", () => {
    for (const biome of BIOMES) {
      const c = contree(biome);
      const r = recolter({ contree: c, date: ETE, terrain: terrainDeLaContree(c), visee: "nourriture", pression: {}, dejaPris: () => 0, total: 40, apport: APPORT });
      if (!r) {
        expect(["glacier", "hot_desert", "cold_desert"]).toContain(biome);
        continue;
      }
      expect(r.trouvailles[0]!.edible).toBe(true);
    }
  });

  it("une réserve ordinaire nourrit pour la journée, même au plus bas dé", () => {
    const c = contree("temperate_deciduous_forest");
    const r = recolter({ contree: c, date: ETE, terrain: "forest", visee: "small_game", pression: {}, dejaPris: () => 0, total: 40, apport: apportDeCueillette(1, 1, 0) })!;
    expect(r.trouvailles.reduce((s, t) => s + t.kg, 0)).toBeGreaterThanOrEqual(NOURRITURE_QUOTA_KG);
  });

  it("aucune espèce à prendre ne laisse une réserve sans nom là où il y en a une à la saison", () => {
    // La forêt tropicale humide, la toundra et le glacier n'avaient ni champignon ni poisson au catalogue.
    expect(especesPossibles(contree("tropical_rainforest"), "wet", "mushrooms").length).toBeGreaterThan(0);
    expect(especesPossibles(contree("tropical_rainforest"), "dry", "mushrooms").length).toBeGreaterThan(0);
    for (const b of ["tundra", "glacier"] as const) expect(especesPossibles(contree(b), "summer", "fish").length).toBeGreaterThan(0);
    const muettes: string[] = [];
    for (const b of BIOMES) for (const f of ["fruits", "mushrooms", "small_game", "fish", "wood"] as const) {
      const c = contree(b);
      const trouve = [ETE, date(274)].some((d) => especesPossibles(c, periodeDe(c.climat, d.phase), f).length > 0);
      if (ABUNDANCE.base[b][f] >= 2 && !trouve) muettes.push(`${b} ${f}`);
    }
    expect(muettes).toEqual([]);
  });

  it("nomme ce qu'on reconnaît, montre les signes du reste", () => {
    const inconnue = especesPossibles(contree("temperate_deciduous_forest"), "autumn", "mushrooms").find((e) => e.key === "rubroboletus_satanas")!;
    expect(inconnue).toMatchObject({ rarity: "rare", edible: false });
    expect(nomVu({ ...inconnue, known: false }, inconnue.name)).toMatch(/^Chapeau blanchâtre/);
    const phrase = phraseDeRecolte({ visee: "mushrooms", total: 17, eauL: 0, trouvailles: [{ nom: "Girolle", known: true, portions: 4, kg: 1, family: "mushrooms" }, { nom: nomVu({ ...inconnue, known: false }, ""), known: false, portions: 1, kg: 0.25, family: "mushrooms" }] });
    expect(phrase).toBe("Une heure à chercher des champignons : Survie 17, réussi. Trouvé : Girolle, 4 portions (1 kg) ; une espèce inconnue (chapeau blanchâtre, dessous rouge, pied rouge et renflé, chair qui bleuit), 1 portion (0,25 kg).");
    expect(phrase).not.toContain("Satan");
  });

  it("ne mange sur place que ce qui manque, et jamais ce qu'on ne reconnaît pas", () => {
    const base = { kind: "plant" as const, family: "fruits" as const, name: "x", signs: "y", weight: 1, kg: 1 };
    const sure = { ...base, key: "a", known: true, edible: true, portions: 5 };
    const douteuse = { ...base, key: "b", known: false, edible: true, portions: 5 };
    expect([...mangerSurPlace([douteuse, sure], 0.5)]).toEqual([["a", 2]]);
    expect(mangerSurPlace([sure], 0).size).toBe(0);
    expect(mangerSurPlace([sure], 9).get("a")).toBe(5);
  });
});
