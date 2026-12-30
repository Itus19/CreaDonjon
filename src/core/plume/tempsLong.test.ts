import { describe, expect, it } from "vitest";
import { TOURNURES_DU_TEMPS_LONG } from "@/src/i18n/plume";
import { MARQUES_DU_VOYAGE } from "@/src/i18n/plume/routeFr";
import { TYPES_IMPREVUS, TYPES_IMPREVUS_EN_MER } from "../voyage/imprevus";
import { fait, ref, type FaitADire, type FaitNarrable } from "./fait";
import { direLeTempsLong, estDuTempsLong, type TempsLongADire } from "./tempsLong";
import { SYMBOLES_DU_TEMPS_LONG } from "./symboles";
import { verifierLesTournures } from "./verifier";

const GUE = ref("v-gue", "Gué-Salé");
export const faits = (...fs: FaitADire[]): FaitNarrable[] => {
  const types: FaitNarrable[] = [];
  for (const f of fs) fait(types, f);
  return types;
};
const dire = (fs: FaitNarrable[], plus: Partial<TempsLongADire> = {}) => direLeTempsLong({ graine: 7, tour: "t1", personne: "tu", nom: "Aube", faits: fs, dejaDites: [], ...plus });
const texte = (fs: FaitNarrable[], plus: Partial<TempsLongADire> = {}) => dire(fs, plus).map((d) => d.texte).join(" ");

const marche = (heures: number, terrain = "forest"): FaitADire => ({ sorte: "route_marche", moyen: { cle: terrain, nom: "" }, mesures: { minutes: heures * 60 }, texte: "Route : 8 h." });
const reste = (heures: number): FaitADire => ({ sorte: "route_reste", cible: GUE, mesures: { heures }, texte: "Reste 60 km." });
const arrivee = (jours: number): FaitADire => ({ sorte: "route_arrivee", cible: GUE, moyen: { cle: "pluie", nom: "des brigands en travers du chemin" }, mesures: { jours, jour: 6 }, texte: "Arrivée à Gué-Salé." });

describe("les tournures du temps long", () => {
  it("passent le vérificateur et n'écrivent aucun chiffre", () => {
    expect(verifierLesTournures(TOURNURES_DU_TEMPS_LONG, SYMBOLES_DU_TEMPS_LONG)).toEqual([]);
    for (const t of TOURNURES_DU_TEMPS_LONG.flatMap((l) => l.textes)) expect(t).not.toMatch(/\d/);
  });
  it("chaque imprévu de la route qui laisse un souvenir a ses mots", () => {
    const sans = [...TYPES_IMPREVUS, ...TYPES_IMPREVUS_EN_MER].filter((t) => t.genre !== "signe" && t.genre !== "alerte" && !MARQUES_DU_VOYAGE[t.key]).map((t) => t.key);
    expect(sans).toEqual([]);
  });
});

describe("la route racontée (V4-315)", () => {
  it("un jour de route se dit en quelques phrases, sans chiffre, aux trois personnes", () => {
    const jour = faits(marche(8), { sorte: "route_campement", texte: "…" }, reste(30));
    for (const personne of ["tu", "vous", "il"] as const)
      for (let i = 0; i < 60; i++) {
        const t = texte(jour, { personne, tour: `t${i}` });
        expect(t).not.toMatch(/\d|[{}[\]|]| {2}|undefined/);
        expect(t).toMatch(/^\p{Lu}/u);
        expect(t.match(/[.!?](?: |$)/g)!.length).toBeLessThanOrEqual(7);
      }
    expect(texte(jour)).toMatch(/Gué-Salé/);
  });

  it("ce qui arrive en chemin se dit toujours, tel que le moteur l'a décrit, sans son retard chiffré", () => {
    const t = texte(faits({ sorte: "route_imprevu", moyen: { cle: "", nom: "Le pont a été emporté : un long détour s'impose." }, texte: "Le pont a été emporté : un long détour s'impose. 3 h de retard." }, marche(8), reste(20)));
    expect(t).toContain("Le pont a été emporté");
    expect(t).not.toMatch(/\d/);
  });

  it("dix jours de route tiennent en trois ou quatre phrases à l'arrivée, et le jour marquant se détache", () => {
    for (let i = 0; i < 40; i++) {
      const dites = dire(faits(marche(5), arrivee(10)), { tour: `t${i}` });
      expect(dites).toHaveLength(3);
      expect(dites[0]!.texte).toMatch(/dix jours/i);
      expect(dites[2]!.texte).toMatch(/sixième jour.*brigands|brigands.*sixième jour/);
    }
  });

  it("un voyage d'un jour n'a pas de bilan", () => {
    expect(texte(faits(marche(5), arrivee(1)))).not.toMatch(/un jour|sixième/);
  });

  it("dix jours à la suite dans la même forêt ne redisent aucune phrase", () => {
    for (let graine = 1; graine <= 20; graine++) {
      let dejaDites: string[] = [];
      const lues: string[] = [];
      for (let j = 0; j < 10; j++) {
        const d = dire(faits(marche(8), { sorte: "route_campement", texte: "…" }), { graine, tour: `j${j}`, dejaDites });
        lues.push(...d.map((x) => x.texte));
        dejaDites = [...dejaDites, ...d.flatMap((x) => x.tournures)];
      }
      expect(new Set(lues).size, `graine ${graine}`).toBe(lues.length);
      expect(dejaDites.every(estDuTempsLong)).toBe(true);
    }
  });

  it("un prix, un refus ou un péage reste une ligne", () => {
    expect(dire(faits({ sorte: "route_note", texte: "Ce lieu n'est pas sur la carte de ce monde." }))).toEqual([]);
  });
});

describe("le repos, la cueillette et la chasse (V4-315)", () => {
  const cas: Record<string, FaitADire[]> = {
    nuit: [{ sorte: "repos_long", moyen: { cle: "applique", nom: "" }, mesures: { heure: 7 }, texte: "Repos long." }],
    "nuit en chemin": [{ sorte: "repos_long", moyen: { cle: "applique", nom: "" }, mesures: { heure: 6 }, circonstances: ["dehors"], texte: "Repos long." }],
    "nuit trop courte": [{ sorte: "repos_long", moyen: { cle: "trop_court", nom: "" }, texte: "Moins de 8 heures." }],
    "nuit de trop": [{ sorte: "repos_long", moyen: { cle: "trop_tot", nom: "" }, texte: "Déjà pris." }],
    "nuit coupée": [{ sorte: "nuit_coupee", moyen: { cle: "nuit", nom: "Une porte claque dans la maison." }, mesures: { minutes: 180 }, texte: "…" }],
    cauchemar: [{ sorte: "nuit_hantee", texte: "…" }],
    pause: [{ sorte: "repos_court", issue: "reussite", texte: "…" }],
    cueillette: [{ sorte: "cueillette", moyen: { cle: "mushrooms", nom: "girolle, ail des ours" }, issue: "reussite", mesures: { quantite: 1 }, texte: "Une heure…" }],
    "cueillette vaine": [{ sorte: "cueillette", moyen: { cle: "fish", nom: "" }, issue: "echec", texte: "…" }],
    bois: [{ sorte: "cueillette", moyen: { cle: "wood", nom: "bois mort" }, issue: "reussite", texte: "…" }],
    eau: [{ sorte: "cueillette", moyen: { cle: "eau", nom: "" }, issue: "reussite", texte: "…" }],
    traque: [{ sorte: "traque", issue: "reussite", cible: ref("elk", "élan"), texte: "…" }, { sorte: "approche_fuite", issue: "echec", mesures: { total: 8, dd: 12 } }],
    depecage: [{ sorte: "depecage", issue: "reussite", cible: ref("elk", "élan"), texte: "…" }],
  };
  it.each(Object.entries(cas))("%s : une à trois phrases, sans chiffre, aux trois personnes", (nom, fs) => {
    const vues = new Set<string>();
    for (const personne of ["tu", "vous", "il"] as const)
      for (let i = 0; i < 40; i++) {
        const t = texte(faits(...fs), { personne, tour: `t${i}` });
        expect(t).not.toMatch(/\d|[{}[\]|]| {2}|undefined|de élan/);
        expect(t).toMatch(/^\p{Lu}/u);
        vues.add(t);
        if (i < 5 && process.env.LIRE) console.log(`${nom} | ${t}`);
      }
    expect(vues.size).toBeGreaterThanOrEqual(4);
  });
  it("ce qui réveille se dit avant le réveil", () => {
    expect(texte(faits(...cas["nuit coupée"]!))).toMatch(/^Une porte claque/);
  });
  it("un repos refusé par la base ou une pause trop courte restent des lignes", () => {
    expect(texte(faits({ sorte: "repos_court", issue: "echec", texte: "…" }, { sorte: "repos_non_applique", texte: "…" }))).toBe("");
  });
});
