import { describe, expect, it } from "vitest";
import { avecLesInstitutions } from "../intrigues/appartenances";
import type { CastPerson } from "../intrigues/casting";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import { conditionDe, graineDeLaCondition, personneDeSociete } from "./condition";
import { CLES_DE_TRACES } from "./reponses";
import { CLASSES, classesDe, CLES_D_INSTITUTIONS, enCentiemes, INSTITUTIONS, tensionDesClasses, type InstitutionPresente, type MesuresDeSociete, type SocietePresente } from "./societe";
import { classeDeLaPersonne, classesEnMots, direLAppartenance, institutionDeLaPersonne, phraseDeLaSociete } from "./societeEnVille";

const ORDINAIRE: MesuresDeSociete = { richesse: 1, misere: 0, piete: 0, guerriere: 0, commerce: 0.3, garnison: 0, guildes: 0, clerge: 0, asservis: 0 };
const MARCHANDE: MesuresDeSociete = { ...ORDINAIRE, richesse: 1.7, commerce: 1, guildes: 0.9 };
const GARNISON: MesuresDeSociete = { ...ORDINAIRE, richesse: 0.7, misere: 0.3, commerce: 0.1, guerriere: 0.6, garnison: 0.8 };

const inst = (key: InstitutionPresente["key"], force = 9): InstitutionPresente => ({ key, since: 812, force, origin: "crisis" });
const ville = (society?: SocietePresente, plus: Record<string, unknown> = {}): SettlementBlockData =>
  zSettlementBlockData.parse({ __v: 1, seed: 7, population: 4_000, zone: "ville", wealth: "correcte", biome: "grassland", ...plus, ...(society ? { history_present: { stability: null, epidemic: null, refugees: 0, war: null, famine: null, society } } : {}) });
const societe = (...institutions: InstitutionPresente[]): SocietePresente => ({ classes: enCentiemes(classesDe(ORDINAIRE)), institutions });
const graines = Array.from({ length: 1_000 }, (_, i) => i + 1);

describe("les classes d'une ville (V4-39)", () => {
  it("somment à 1, et une ville marchande n'a pas celles d'une ville de garnison de même taille", () => {
    for (const m of [ORDINAIRE, MARCHANDE, GARNISON]) {
      const c = classesDe(m);
      expect(c.reduce((s, x) => s + x, 0)).toBeCloseTo(1, 9);
      expect(Math.min(...c)).toBeGreaterThan(0);
      expect(enCentiemes(c).reduce((s, x) => s + x, 0)).toBe(100);
    }
    const [a, b] = [classesDe(MARCHANDE), classesDe(GARNISON)];
    expect(a[CLASSES.indexOf("owners")]).toBeGreaterThan(b[CLASSES.indexOf("owners")]!);
    expect(b[CLASSES.indexOf("arms")]).toBeGreaterThan(2 * a[CLASSES.indexOf("arms")]!);
    expect(classesEnMots({ classes: enCentiemes(a), institutions: [] })).not.toEqual(classesEnMots({ classes: enCentiemes(b), institutions: [] }));
  });

  it("restent possibles au pire : misère entière, un tiers de gens tenus, garnison pleine", () => {
    const pire = classesDe({ richesse: 3, misere: 1, piete: 1, guerriere: 1, commerce: 1, garnison: 1, guildes: 1, clerge: 1, asservis: 0.3 });
    expect(Math.min(...pire)).toBeGreaterThanOrEqual(0);
    expect(tensionDesClasses(pire)).toBeLessThanOrEqual(1);
  });

  it("se tendent quand beaucoup sont à l'écart et que peu possèdent beaucoup ; des soldats calment", () => {
    const inegale = { ...MARCHANDE, misere: 0.6 };
    expect(tensionDesClasses(classesDe(inegale))).toBeGreaterThan(tensionDesClasses(classesDe(MARCHANDE)));
    expect(tensionDesClasses(classesDe({ ...inegale, garnison: 1 }))).toBeLessThan(tensionDesClasses(classesDe(inegale)));
  });
});

describe("le catalogue des institutions", () => {
  it("chacune naît d'une réponse connue ou d'un terreau (la maison d'aventure, des bandes chassées, V4-352), et aucune n'est contraire à ce qui la fonde", () => {
    for (const cle of CLES_D_INSTITUTIONS) {
      const d = INSTITUTIONS[cle];
      for (const t of [...d.traces, ...d.contraires]) expect(CLES_DE_TRACES, cle).toContain(t);
      expect(d.traces.length > 0 || d.terreau !== undefined, cle).toBe(cle !== "adventurers_hall");
      expect(d.traces.filter((t) => d.contraires.includes(t)), cle).toEqual([]);
      for (const p of Object.values(d.membres)) expect(p).toBeLessThanOrEqual(1);
    }
  });
});

describe("une personne et la société de sa ville", () => {
  const gens = (archetype: string, v: SettlementBlockData, plus: { adulte?: boolean; tenue?: boolean } = {}) => graines.filter((seed) => institutionDeLaPersonne({ seed, archetype, adulte: true, ...plus }, v) !== null).length / graines.length;

  it("est d'une guilde selon son métier et le poids de la guilde, toujours la même ; jamais un enfant ni une personne tenue", () => {
    const forte = ville(societe(inst("merchant_guild", 10)));
    const faible = ville(societe(inst("merchant_guild", 2)));
    expect(gens("marchand_etabli", forte)).toBeCloseTo(0.85, 1);
    expect(gens("marchand_etabli", faible)).toBeLessThan(0.55);
    expect(gens("pretre", forte)).toBe(0);
    expect(gens("marchand_etabli", ville())).toBe(0);
    expect(gens("marchand_etabli", forte, { adulte: false })).toBe(0);
    expect(gens("marchand_etabli", forte, { tenue: true })).toBe(0);
    const p = { seed: 12, archetype: "marchand_etabli", adulte: true };
    expect(institutionDeLaPersonne(p, forte)).toEqual(institutionDeLaPersonne(p, forte));
  });

  it("a la classe de son métier, puis celle de ce qu'elle a", () => {
    const p = { seed: 1, adulte: true };
    expect(classeDeLaPersonne({ ...p, archetype: "garde" }, "destitute")).toBe("arms");
    expect(classeDeLaPersonne({ ...p, archetype: "artisan" }, "enough")).toBe("workers");
    expect(classeDeLaPersonne({ ...p, archetype: "artisan" }, "destitute")).toBe("outcasts");
    expect(classeDeLaPersonne({ ...p, archetype: "artisan" }, "wealthy")).toBe("owners");
    expect(classeDeLaPersonne({ ...p, archetype: "noble", tenue: true }, "enough")).toBe("outcasts");
  });

  it("n'est pas laissée dans la misère par les siens, sauf si une intrigue l'a ruinée ; sans guilde, personne ne doit à une guilde", () => {
    const v = ville(societe(inst("craft_guilds", 10)), { wealth: "modeste" });
    let membres = 0;
    for (const seed of graines) {
      const p = { seed, archetype: "artisan" };
      if (institutionDeLaPersonne(personneDeSociete(p, v), v) === null) continue;
      membres += 1;
      expect(conditionDe(p, v).aisance).not.toBe("destitute");
      expect(conditionDe({ ...p, ruinee: true }, v).aisance).toBe("destitute");
    }
    expect(membres).toBeGreaterThan(500);
    const envers = (x: SettlementBlockData) => new Set(graines.map((seed) => conditionDe({ seed, archetype: "artisan" }, x).dette?.envers));
    expect(envers(v)).toContain("guild");
    expect(envers(ville(societe(inst("school"))))).not.toContain("guild");
    expect(envers(ville())).toContain("guild");
  });

  it("garde son institution quand elle devient une page, dans le vivier des intrigues", () => {
    const v = ville(societe(inst("merchant_guild", 10)));
    const id = Array.from({ length: 50 }, (_, i) => `notable-${i}`).find((x) => institutionDeLaPersonne({ seed: graineDeLaCondition(v, x), archetype: "marchand_etabli", adulte: true }, v))!;
    const p: CastPerson = { id, siteId: "v", motive: null, archetype: "marchand_etabli", poles: {}, isPlayer: false };
    const [notable] = avecLesInstitutions([p], v, "v", new Map());
    const [page, ailleurs, joueur] = avecLesInstitutions([{ ...p, id: "page" }, { ...p, siteId: "w" }, { ...p, isPlayer: true }], v, "v", new Map([[id, "page"]]));
    expect(notable!.institution).toBe("merchant_guild");
    expect(page!.institution).toBe("merchant_guild");
    expect(ailleurs!.institution).toBeUndefined();
    expect(joueur!.institution).toBeUndefined();
  });
});

describe("la société en mots", () => {
  it("dit ce que chaque institution fait et veut, sans une part ni un poids en nombre", () => {
    const texte = phraseDeLaSociete({ classes: enCentiemes(classesDe(GARNISON)), institutions: [inst("military_order"), inst("smugglers", 3)] });
    expect(texte).toContain("pleine de soldats");
    expect(texte).toContain("née d'une crise en l'an 812");
    expect(texte).toContain("ce qu'elle veut : avoir toujours un ennemi");
    expect(texte.replace("812", "").replace("812", "")).not.toMatch(/\d/);
    expect(direLAppartenance(inst("smugglers"))).toContain("et le cache");
    expect(direLAppartenance(inst("school"))).not.toContain("cache");
    expect(phraseDeLaSociete({ classes: enCentiemes(classesDe(ORDINAIRE)), institutions: [] })).toBe("");
  });
});
