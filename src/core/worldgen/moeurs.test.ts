import { describe, expect, it } from "vitest";
import { notablesOfCity } from "../intrigues/notables";
import { amitieDansLaScene, secretDesMoeurs } from "../rules/sceneLife";
import type { SceneState } from "../rules/scene";
import { zHistorySummary } from "../schemas/blocks/historySummary";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import { histoireDe } from "./history/histoire";
import { MONDE_ESSAI } from "./history/mondeEssai";
import { simulateHistory } from "./history/simulate";
import { amitieDansLaVille, convictionsDansLaVille, phraseDesMoeurs, premierAbord, traitsDesMoeurs, type Mores } from "./moeurs";
import { initialRegime } from "./regime";
import { villeAuPresent } from "./toWorldExport";

const MESUREES: Mores = [0, 1, -2, 2, 0, 1];
const FERMEE: Mores = [-3, -8, -9, 5, -4, 7];
const OUVERTE: Mores = [3, 8, 9, 0, 9, -5];
const gens = Array.from({ length: 200 }, (_, k) => `pnj-${k}`);

const ville = (mores?: Mores): SettlementBlockData =>
  zSettlementBlockData.parse({
    __v: 1,
    seed: 7,
    population: 5_000,
    zone: "ville",
    wealth: "correcte",
    biome: "grassland",
    history_present: { stability: null, famine: null, epidemic: null, refugees: 0, war: null, ...(mores ? { mores } : {}) },
  });
const moyenne = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe("les mœurs en mots (V4-35)", () => {
  it("dit les traits les plus marqués, accordés, et jamais un nombre", () => {
    expect(phraseDesMoeurs(FERMEE)).toBe("très méfiante envers les étrangers, très autoritaire et très belliqueuse");
    expect(phraseDesMoeurs(FERMEE, "m", 1)).toBe("très méfiant envers les étrangers");
    expect(traitsDesMoeurs(OUVERTE)).toHaveLength(3);
    expect(traitsDesMoeurs([0, 0, 0, 6, 3, 0])).toEqual([{ mot: "très pieuse", fort: true }, { mot: "solidaire", fort: false }]);
    expect(phraseDesMoeurs(FERMEE)).not.toMatch(/\d/);
  });

  it("se tait sur des mœurs mesurées", () => {
    expect(phraseDesMoeurs(MESUREES)).toBeNull();
  });
});

describe("les gens de la ville", () => {
  it("leurs convictions suivent la ville en moyenne, chacun avec son écart : un esprit libre vit dans une ville autoritaire", () => {
    const ordre = gens.map((_, k) => convictionsDansLaVille(FERMEE, k).order_freedom ?? 0);
    expect(moyenne(ordre)).toBeLessThan(-25);
    expect(Math.max(...ordre)).toBeGreaterThan(0);
    expect(convictionsDansLaVille(FERMEE, 3)).toEqual(convictionsDansLaVille(FERMEE, 3));
  });

  it("les notables gardent leur tirage d'origine, déplacé par les mœurs ; sans mœurs rien ne change", () => {
    const sans = notablesOfCity(ville(), "v");
    const avec = notablesOfCity(ville(OUVERTE), "v");
    expect(avec.relations).toEqual(sans.relations);
    expect(avec.people.map((p) => [p.id, p.archetype, p.motive, p.label])).toEqual(sans.people.map((p) => [p.id, p.archetype, p.motive, p.label]));
    expect(sans.people.every((p) => p.valeurs === undefined)).toBe(true);
    const altruisme = (ps: typeof sans.people) => moyenne(ps.map((p) => p.poles.altruism_selfishness ?? 0));
    expect(altruisme(avec.people)).not.toBe(altruisme(sans.people));
    expect(avec.people.every((p) => Object.values(p.valeurs ?? {}).length === 5)).toBe(true);
  });

  it("le régime en hérite : on tient mieux une ville qui aime obéir", () => {
    const sans = initialRegime(ville()).equilibrium;
    const avec = initialRegime(ville(FERMEE)).equilibrium;
    expect(avec.grip).toBe(sans.grip + 16);
    expect(avec.cohesion).toBeLessThan(sans.cohesion);
    expect(initialRegime(ville([0, 0, 0, 0, 0, 0])).equilibrium).toEqual(sans);
  });
});

describe("l'accueil fait au personnage", () => {
  it("une ville fermée reçoit froidement, une ville ouverte cordialement, avec des exceptions", () => {
    const froid = gens.map((g) => premierAbord(FERMEE, g) ?? 0);
    const chaud = gens.map((g) => premierAbord(OUVERTE, g) ?? 0);
    expect(moyenne(froid)).toBeLessThan(-30);
    expect(moyenne(chaud)).toBeGreaterThan(30);
    expect(froid.some((v) => v > -20)).toBe(true);
    expect(froid.some((v) => v <= -34)).toBe(true);
  });

  it("des mœurs mesurées ne rendent personne Hostile ni Amical", () => {
    for (const g of gens) expect(Math.abs(premierAbord([0, 0, 0, 0, 0, 0], g) ?? 0)).toBeLessThan(34);
  });

  it("s'efface à mesure qu'un vrai lien se fait, sans saut", () => {
    const g = gens[0];
    const abord = premierAbord(FERMEE, g) ?? 0;
    expect(amitieDansLaVille(null, FERMEE, g)).toBe(abord);
    expect(amitieDansLaVille(40, FERMEE, g)).toBe(40);
    expect(amitieDansLaVille(-80, OUVERTE, g)).toBe(-80);
    let avant = amitieDansLaVille(0, FERMEE, g) ?? 0;
    for (let lien = 1; lien <= 34; lien++) {
      const v = amitieDansLaVille(lien, FERMEE, g) ?? 0;
      expect(v).toBeGreaterThanOrEqual(avant);
      expect(v - avant).toBeLessThanOrEqual(4);
      avant = v;
    }
    expect(amitieDansLaVille(12, undefined, g)).toBe(12);
    expect(amitieDansLaVille(null, undefined, g)).toBeNull();
  });

  it("dans la scène : seulement les gens du lieu, ni une personne à gages ni un compagnon", () => {
    const scene = { locationId: "auberge", life: { locationId: "auberge", settlement: ville(FERMEE) }, gages: { pj: [{ entityId: "porteur" }] }, compagnons: { pj: { entityId: "loup" } } } as unknown as SceneState;
    expect(amitieDansLaScene(scene, "aubergiste", null)).toBe(premierAbord(FERMEE, "aubergiste"));
    expect(amitieDansLaScene(scene, "porteur", null)).toBeNull();
    expect(amitieDansLaScene(scene, "loup", null)).toBeNull();
    expect(secretDesMoeurs(scene)[0]?.text).toContain("très autoritaire");
    const ailleurs = { ...scene, locationId: "foret" } as SceneState;
    expect(amitieDansLaScene(ailleurs, "aubergiste", null)).toBeNull();
    expect(secretDesMoeurs(ailleurs)).toEqual([]);
  });
});

describe("du résumé de l'histoire à la page de la ville", () => {
  const resume = simulateHistory(MONDE_ESSAI, { years: 300 }).summary!;

  it("le résumé porte les mœurs de chaque ville qui vit et de chaque peuple, et reste valide", () => {
    expect(() => zHistorySummary.parse(resume)).not.toThrow();
    const villes = new Set(resume.present?.mores?.towns.map((t) => t[0]));
    for (const s of MONDE_ESSAI.sites) expect(villes.has(s.id)).toBe(true);
    expect(resume.present?.mores?.peoples).toHaveLength(MONDE_ESSAI.cultures.length);
  });

  it("le bloc Ville les reçoit ; un résumé d'avant ne lui donne rien", () => {
    const site = MONDE_ESSAI.sites[0];
    expect(villeAuPresent(site, resume).history_present?.mores).toEqual(resume.present?.mores?.towns.find((t) => t[0] === site.id)?.[1]);
    const ancien = { ...resume, present: { ...resume.present!, mores: undefined } };
    expect(villeAuPresent(site, ancien).history_present).not.toHaveProperty("mores");
  });

  it("la section « Histoire » les dit en mots, à l'année du présent", () => {
    const site = MONDE_ESSAI.sites[0];
    const etat = MONDE_ESSAI.states[0];
    const present = { ...resume.present!, mores: { towns: [[site.id, FERMEE], [etat.capitalSiteId, OUVERTE]] as [string, Mores][], peoples: MONDE_ESSAI.cultures.map((c) => [c.id, OUVERTE] as [string, Mores]) } };
    const lignes = histoireDe({ kind: "ville", siteId: site.id }, { ...resume, present }, [], MONDE_ESSAI);
    const ligne = lignes.find((l) => l.text.startsWith("Une ville"));
    expect(ligne).toEqual({ year: resume.presentYear, text: "Une ville très méfiante envers les étrangers, très autoritaire et très belliqueuse, née d'une société très accueillante, très solidaire et très éprise de liberté." });
    const royaume = histoireDe({ kind: "etat", stateId: etat.id }, { ...resume, present }, [], MONDE_ESSAI);
    expect(royaume.some((l) => /^Sa capitale, .+, est très /.test(l.text))).toBe(true);
  });
});
