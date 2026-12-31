import { describe, expect, it } from "vitest";
import { contenuDuRuleset, sourcesParDefaut } from "../rules/profil";
import { REGLAGES_PAR_DEFAUT, zReglagesDuMonde } from "../worldgen/reglagesDuMonde";
import { defautsDuProfil, REGISTRE, reglagesMasques, sansLesDomaines, valeurPermise } from "./registreDesReglages";
import { DEFAULT_TABLE_SETTINGS, zCampaignTableSettings } from "./tableSettings";

const srd = contenuDuRuleset(["class", "species", "item", "spell"], { heriteDuSrd: true });
const sansClasses = contenuDuRuleset(["species", "item", "spell"], { heriteDuSrd: true });

describe("le registre des réglages (V4-417)", () => {
  it("chaque réglage des schémas y a son entrée, et rien d'autre", () => {
    expect(Object.keys(REGISTRE.table).sort()).toEqual(Object.keys(DEFAULT_TABLE_SETTINGS).sort());
    expect(Object.keys(REGISTRE.monde).sort()).toEqual(Object.keys(zReglagesDuMonde.shape).sort());
    expect(Object.keys(REGLAGES_PAR_DEFAUT).sort()).toEqual(Object.keys(zReglagesDuMonde.shape).sort());
  });
  it("un réglage de table fixé à la création est absent du schéma d'écriture", () => {
    const ecrits = Object.keys(zCampaignTableSettings.shape);
    for (const [cle, e] of Object.entries(REGISTRE.table)) expect(e.fixe && ecrits.includes(cle), cle).toBe(false);
    // Ceux-là se changent en jeu, mais chacun par sa route à lui.
    expect(Object.entries(REGISTRE.table).filter(([cle, e]) => !e.fixe && !ecrits.includes(cle)).map(([cle]) => cle).sort()).toEqual(["monstres_devoiles", "play_style"]);
  });
});

describe("les défauts d'un profil", () => {
  it("le SRD et le D&D personnel suivent leurs règles", () => {
    for (const p of ["srd", "dnd_personnel"] as const) expect(defautsDuProfil(sourcesParDefaut(p, srd))).toEqual({ langues: "rules", services: "simple", denrees: "rules", butin: "manual" });
  });
  it("un jeu sans classes confie les langues et les prix au monde", () => {
    expect(defautsDuProfil(sourcesParDefaut("sans_classes", sansClasses))).toEqual({ langues: "peoples", services: "alive", denrees: "scarcity", butin: "assembled" });
  });
  it("hors profil, les défauts restent ceux d'aujourd'hui", () => {
    expect(REGLAGES_PAR_DEFAUT).toMatchObject({ langues: "simple", services: "simple", denrees: "scarcity" });
    expect(zReglagesDuMonde.parse({})).toEqual({});
  });
  it("changer de règles ne reprend que les réglages d'un domaine", () => {
    expect(sansLesDomaines({ langues: "peoples", services: "alive", denrees: "rules", politique: "alive" })).toEqual({ politique: "alive" });
  });
});

describe("ce que l'écran montre", () => {
  it("un réglage qui précise un domaine confié aux règles est masqué, sauf s'il s'en écarte", () => {
    expect([...reglagesMasques({ services: "simple", denrees: "rules" })]).toEqual(["denrees"]);
    expect([...reglagesMasques({ services: "alive", denrees: "rules" })]).toEqual([]);
    // Un monde d'avant : les denrées y suivent déjà leur rareté, et cela se voit.
    expect([...reglagesMasques({})]).toEqual([]);
  });
  it("une source que le jeu de règles ne contient pas n'est pas offerte", () => {
    const nu = contenuDuRuleset(["species"], { heriteDuSrd: false });
    expect(valeurPermise(nu, "langues", "rules")).toBe(false);
    expect(valeurPermise(nu, "services", "simple")).toBe(false);
    expect(valeurPermise(nu, "langues", "peoples")).toBe(true);
    expect(valeurPermise(nu, "politique", "alive")).toBe(true);
    expect(valeurPermise(srd, "langues", "rules")).toBe(true);
  });
});
