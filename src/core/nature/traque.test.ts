import { describe, expect, it } from "vitest";
import { DANGER_FACTOR, imprevuALHeure, tauxHoraire, typeImprevu, type LieuDeRoute } from "../voyage/imprevus";
import type { InventoryBlockData } from "../schemas/blocks/inventory";
import { climateOf, DEFAULT_WORLD_CLIMATE } from "../weather/climate";
import type { Biome } from "../worldgen/biomes";
import { betesDeLaRoute, especeDeBete, facteurDesBetes, phraseDeLaNuit, phraseDesTraces, vitIci } from "./betes";
import { RESERVE_FAMILIES, type ReserveFamily } from "./catalogue";
import { viseeDeRecolte } from "./lexique";
import type { Contree, NiveauDeReserve } from "./reserve";
import {
  ajouterUnePeau, apresLaMise, betePistee, carcassesFraiches, ddDeLaPiste, depecageEcrit, depecer, issueDeLApproche, jeterLaViandeGatee, phraseDesCarcasses, phraseDuDepecage, poidsDeLaPeau, traqueEcrite, valeurDeLaPeau,
} from "./traque";

/** V4-78 — les bêtes de la route, la traque, la carcasse. */
const contree = (biome: Biome, relief: Contree["relief"] = []): Contree => ({ id: "s1", biome, relief, population: 0, climat: climateOf({ biome }, DEFAULT_WORLD_CLIMATE), graineMeteo: 9, perteDeLAnnee: 0 });
const niveaux = (p: Partial<Record<ReserveFamily, NiveauDeReserve>> = {}) => Object.fromEntries(RESERVE_FAMILIES.map((f) => [f, p[f] ?? "ordinaire"])) as Record<ReserveFamily, NiveauDeReserve>;
const bete = (k: string) => especeDeBete(k)!;

describe("les bêtes de la route", () => {
  it("à gibier rare et prédateurs nombreux, elles sont plus fréquentes qu'à gibier abondant (graine fixe)", () => {
    const compter = (betes: number, key: string) => {
      const lieu: LieuDeRoute = { cle: "a|b|trail", kind: "trail", terrain: "forest", kmDeLaVille: 20, regime: null, betes };
      let n = 0;
      for (let day = 0; day < 1500; day++) for (let hour = 8; hour < 16; hour++) if (imprevuALHeure({ worldSeed: 4, lieu, danger: "normal", day, hour })?.key === key) n++;
      return n;
    };
    const faim = facteurDesBetes(niveaux({ predators: "abondant", big_game: "rare", small_game: "rien" }));
    const paix = facteurDesBetes(niveaux({ predators: "rare", big_game: "abondant", small_game: "foisonnant" }));
    expect(faim).toBeGreaterThan(paix);
    for (const k of ["bete", "traces_de_bete"]) expect(compter(faim, k), k).toBeGreaterThan(1.5 * compter(paix, k));
    expect(facteurDesBetes(niveaux())).toBe(1);
  });

  it("le réglage des routes garde la main, et les brigands n'en dépendent pas", () => {
    const lieu: LieuDeRoute = { cle: "a|b|road", kind: "road", terrain: "forest", kmDeLaVille: 5, regime: null };
    const bandits = typeImprevu("brigands")!;
    expect(tauxHoraire(bandits, { ...lieu, betes: 3 }, "normal")).toBe(tauxHoraire(bandits, lieu, "normal"));
    const b = typeImprevu("bete")!;
    expect(tauxHoraire(b, { ...lieu, betes: 3 }, "calm") / tauxHoraire(b, { ...lieu, betes: 3 }, "perilous")).toBeCloseTo(DANGER_FACTOR.calm / DANGER_FACTOR.perilous);
  });

  it("suivent le biome, le relief et le climat ; jamais une bête de l'eau ni des terres perdues", () => {
    expect(vitIci(bete("lion"), contree("savanna"))).toBe(true);
    expect(vitIci(bete("dire-wolf"), contree("taiga"))).toBe(false);
    expect(vitIci(bete("dire-wolf"), contree("taiga", ["hill"]))).toBe(true);
    for (const b of ["marine", "wetland"] as const) for (const c of betesDeLaRoute(contree(b, ["coast", "river"]))) expect(["reef-shark", "killer-whale", "swarm-of-piranhas", "tyrannosaurus-rex"]).not.toContain(c.key);
    expect(betesDeLaRoute(contree("taiga")).map((c) => c.key)).not.toContain("deer");
  });

  it("laissent des signes en français, propres au pays", () => {
    for (let s = 0; s < 40; s++) {
      expect(phraseDesTraces(contree("taiga"), s)).toMatch(/(empreintes|traces) (de |d')/);
      expect(phraseDeLaNuit(contree("savanna"), s)).not.toMatch(/loup/);
    }
    expect(phraseDeLaNuit(contree("glacier"), 1)).toMatch(/\.$/);
  });
});

describe("la phrase", () => {
  it("lit une traque, nommée ou non", () => {
    expect(traqueEcrite("Je traque un cerf dans les bois")).toEqual({ especes: ["deer"] });
    expect(traqueEcrite("Je chasse le gros gibier")).toEqual({ especes: [] });
    expect(traqueEcrite("Je pars chasser le sanglier")).toEqual({ especes: ["boar"] });
    expect(traqueEcrite("Je suis la piste d'un ours")).toEqual({ especes: ["brown-bear", "black-bear", "polar-bear"] });
    expect(traqueEcrite("Je traque l'ours brun")).toEqual({ especes: ["brown-bear"] });
    expect(traqueEcrite("Je piste une bête")).toEqual({ especes: [] });
    expect(traqueEcrite("Je traque des sangliers géants")).toEqual({ especes: ["giant-boar"] });
  });
  it("laisse le reste aux collets, au récit ou au combat", () => {
    for (const t of ["Je chasse", "Je chasse du petit gibier", "Je traque le voleur", "Je chasse le loup du campement", "Je chasse un lièvre", "Je traque un gobelin", "Je dors"]) expect(traqueEcrite(t), t).toBeNull();
    expect(viseeDeRecolte("Je chasse un lièvre")).toBe("small_game");
  });
  it("lit le dépeçage", () => {
    for (const t of ["Je dépèce la bête", "J'écorche le loup", "Je prends la viande et la peau", "Je récupère de la viande", "Je débite la carcasse"]) expect(depecageEcrit(t), t).toBe(true);
    for (const t of ["Je mange la viande", "Je débite des mensonges", "Je prends la route"]) expect(depecageEcrit(t), t).toBe(false);
  });
});

describe("la piste", () => {
  it("rend une bête d'ici, à la mesure du personnage quand il ne la nomme pas ; rien si la réserve est vide", () => {
    for (let jour = 0; jour < 30; jour++) expect(betePistee(contree("savanna"), jour, niveaux(), [], 100)!.xp).toBeLessThanOrEqual(100);
    expect(betePistee(contree("savanna"), 1, niveaux(), ["elephant"], 100)?.key).toBe("elephant");
    expect(betePistee(contree("hot_desert"), 1, niveaux(), ["deer"], 100)).toBeNull();
    expect(betePistee(contree("taiga"), 1, niveaux({ big_game: "rien" }), [], 100)).toBeNull();
    expect(betePistee(contree("taiga"), 1, niveaux({ big_game: "rien" }), ["brown-bear"], 100)?.key).toBe("brown-bear");
    expect(betePistee(contree("taiga"), 3, niveaux(), [], 100)).toEqual(betePistee(contree("taiga"), 3, niveaux(), [], 100));
  });
  it("le DD baisse quand la bête abonde", () => {
    expect(ddDeLaPiste("forest", bete("deer"), niveaux({ big_game: "abondant" }))).toBe(8);
    expect(ddDeLaPiste("forest", bete("deer"), niveaux({ big_game: "rare" }))).toBe(12);
  });
  it("vue, une proie détale ; un sanglier ou un ours fait face", () => {
    expect(issueDeLApproche(bete("deer"), 15, 12)).toBe("surprise");
    expect(issueDeLApproche(bete("deer"), 8, 12)).toBe("fuite");
    expect(issueDeLApproche(bete("boar"), 8, 12)).toBe("face");
    expect(issueDeLApproche(bete("brown-bear"), 8, 12)).toBe("face");
  });
});

describe("la carcasse", () => {
  const VIDE: InventoryBlockData = { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } };
  const mise = (especes: string[], mortes: number) =>
    apresLaMise({ betes: { contree: "s1", joursParAn: 365, creatures: especes.map((espece, i) => ({ entityId: `e${i}`, espece })) }, mortes: new Set(especes.slice(0, mortes).map((_, i) => `e${i}`)), prelevements: [], carcasses: [], jour: 10, locationId: "bois" });

  it("chaque bête tuée pèse sur sa famille ; celle qui a fui, non ; un gobelin non plus", () => {
    const { prelevements, carcasses, tombees } = mise(["deer", "deer"], 1);
    expect(prelevements).toEqual([{ contree: "s1", famille: "big_game", crans: 0.25, jour: 10 }]);
    expect(carcasses).toEqual([{ espece: "deer", locationId: "bois", jour: 10, kg: 35, peau: true }]);
    expect(phraseDesCarcasses(tombees)).toBe("À dépecer sur place, une heure de travail : cerf.");
    expect(mise(["wolf"], 1).prelevements[0]!.famille).toBe("predators");
    expect(mise(["goblin-warrior"], 1)).toMatchObject({ prelevements: [], carcasses: [] });
  });

  it("donne sa viande et sa peau, ce que le sac peut porter, et garde le reste", () => {
    const { carcasses } = mise(["deer"], 1);
    const p = { locationId: "bois", jour: 10, phrase: "Je dépèce le cerf" };
    const tout = depecer(carcasses, { ...p, placeLb: null })!;
    expect(tout).toMatchObject({ portions: 140, kg: 35, peau: true, carcasses: [] });
    expect(phraseDuDepecage(tout)).toBe("Une heure à dépecer la carcasse de cerf : 35 kg de viande et la peau.");
    const serre = depecer(carcasses, { ...p, placeLb: 30 })!;
    expect(serre.portions * 0.25 * 2.2046 + poidsDeLaPeau(bete("deer"))).toBeLessThanOrEqual(30);
    expect(serre.carcasses).toEqual([{ ...carcasses[0], kg: 35 - serre.kg, peau: false }]);
    expect(phraseDuDepecage(depecer(carcasses, { ...p, placeLb: 0 })!)).toContain("trop lourd");
    expect(depecer(carcasses, { ...p, placeLb: null, locationId: "ailleurs" })).toBeNull();
    expect(depecer(carcasses, { ...p, placeLb: null, jour: 14 })).toBeNull();
    expect(carcassesFraiches(carcasses, 13)).toHaveLength(1);
  });

  it("une grande bête demande plusieurs heures", () => {
    const d = depecer(mise(["mammoth"], 1).carcasses, { locationId: "bois", jour: 10, phrase: "Je dépèce", placeLb: null })!;
    expect([d.kg, d.resteKg]).toEqual([50, 1950]);
  });

  it("les peaux s'empilent et se vendent au poids ; la viande passée se jette", () => {
    const deux = ajouterUnePeau(ajouterUnePeau(VIDE, bete("deer"), "a"), bete("deer"), "b");
    expect(deux.items).toEqual([expect.objectContaining({ id: "a", label: "Peau de cerf", qty: 2 })]);
    expect(valeurDeLaPeau("deer")).toBe(350);
    expect(valeurDeLaPeau("wolf")).toBeGreaterThan(0);
    const viande = { id: "v", label: "Viande de cerf", qty: 4, wild: { family: "big_game" as const, known: true, species: "deer", edible: true, fresh_until: 13 } };
    const sac = { ...deux, items: [...deux.items, viande] } as InventoryBlockData;
    expect(jeterLaViandeGatee(sac, 13)).toEqual({ inv: sac, jetees: [] });
    expect(jeterLaViandeGatee(sac, 14)).toEqual({ inv: deux, jetees: ["Viande de cerf"] });
  });
});
