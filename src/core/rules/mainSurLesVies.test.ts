import { describe, expect, it } from "vitest";
import { zSettlementBlockData } from "../schemas/blocks/settlement";
import { garderLesFaits, rangerLesVies, zViesSuivies, type FaitGarde, type VieSuivie } from "../worldgen/filDeVieEtat";
import { ceQuiLuiEstArrive, ecrireUnFaitDeVie, retirerUnFaitDeVie, viesPourLeMj } from "./mainSurLesVies";
import { emptyScene, type SceneState } from "./scene";
import { avancerLesVies, secretDesVies } from "./viesDesGens";

const ville = zSettlementBlockData.parse({ __v: 1, seed: 99, siteId: "v-1", population: 8_000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest" });
const QUAND = 4_972; // printemps 1243
const ODILE: VieSuivie = {
  id: "odile", nom: "Odile", ville: "ville", seed: 7, age: 40, adulte: 18, vie: 90, depuis: QUAND,
  depart: { bourse: 2, dette: 1, toit: "rent", travail: "steady", metier: "personnel_de_lieu", sante: "well", faim: false, cran: 0, epuisees: [], repit: false, choc: false, absente: null, unie: false, enfants: 0 },
  ordinaire: { bourse: 2, toit: "rent", travail: "steady" }, gestes: [], faits: [],
};
const scene = (plus: Partial<VieSuivie> = {}): SceneState => ({ ...emptyScene("auberge", { day: 10, hour: 20, minute: 0 }), vies: { gens: [{ ...ODILE, ...plus }], maux: {} } });
const ecrire = (s: SceneState, quoi: Parameters<typeof ecrireUnFaitDeVie>[1]["quoi"], plus: Partial<Parameters<typeof ecrireUnFaitDeVie>[1]> = {}) => {
  const r = ecrireUnFaitDeVie(s, { id: "odile", quoi, texte: null, dit: true, quand: QUAND, settlement: ville, ...plus });
  if (!r.ok) throw new Error(r.raison);
  return r.scene;
};
const vie = (s: SceneState) => s.vies!.gens[0]!;
const fait = (saison: number, quoi: string, plus: Partial<FaitGarde> = {}): FaitGarde => ({ saison, quoi, cause: "poverty", dit: true, ...plus });

describe("ce que la page d'une personne montre (V4-361)", () => {
  it("les faits appris, datés, le plus récent d'abord ; jamais ce qu'elle cache ni ce qu'on n'a pas appris", () => {
    const v = { ...ODILE, faits: [fait(QUAND - 8, "ruin"), fait(QUAND - 5, "borrow"), fait(QUAND - 4, "take_bribe"), fait(QUAND - 3, "bereavement", { dit: false }), fait(QUAND, "return")] };
    expect(ceQuiLuiEstArrive(v)).toEqual([
      { quand: "printemps 1243", texte: "Odile est de retour en ville." },
      { quand: "printemps 1241", texte: "Odile a perdu sa place, faute d'argent. Quelqu'un d'autre fait son travail." },
    ]);
    expect(ceQuiLuiEstArrive(undefined)).toEqual([]);
  });

  it("un vol appris par la prison se raconte encore une fois la peine finie", () => {
    expect(ceQuiLuiEstArrive({ ...ODILE, faits: [fait(QUAND, "steal")] })[0]!.texte).toBe("Odile a dormi en prison pour un vol.");
  });

  it("l'outil du MJ ne dit pas ce que le moteur a tiré sans le dire", () => {
    const [v] = viesPourLeMj({ gens: [{ ...ODILE, faits: [fait(QUAND, "wedding", { dit: false }), fait(QUAND, "ruin", { dit: false, mj: true })] }], maux: {} });
    expect(v!.faits.map((f) => f.quoi)).toEqual(["ruin"]);
  });
});

describe("la main du MJ (V4-361)", () => {
  it("un fait change la vie d'où elle repart, et ses mots remplacent la phrase du moteur", () => {
    const s = ecrire(scene(), "departure", { texte: "Odile a suivi une troupe de théâtre." });
    expect(vie(s).depart.absente).toBe("left");
    expect(ceQuiLuiEstArrive(vie(s))).toEqual([{ quand: "printemps 1243", texte: "Odile a suivi une troupe de théâtre." }]);
    expect(secretDesVies(s, [{ id: "odile", name: "Odile" }])[0]!.text).toContain("troupe de théâtre");
  });

  it("un fait caché n'est pas envoyé à la page, mais le récit du MJ le sait", () => {
    const s = ecrire(scene(), "bereavement", { dit: false });
    expect(ceQuiLuiEstArrive(vie(s))).toEqual([]);
    expect(viesPourLeMj(s.vies)[0]!.faits).toHaveLength(1);
    expect(secretDesVies(s, [{ id: "odile", name: "Odile" }])).toHaveLength(1);
  });

  it("il l'emporte : morte de la main du MJ, elle le reste au retour", () => {
    const s = ecrire(scene(), "death");
    const suite = avancerLesVies(s, { ville: "ville", settlement: ville, quand: QUAND + 40 });
    expect(suite.vies.gens[0]!.depart.sante).toBe("dead");
    expect(ceQuiLuiEstArrive(suite.vies.gens[0])).toEqual([{ quand: "printemps 1243", texte: "La mort a emporté Odile." }]);
    expect(ecrireUnFaitDeVie(s, { id: "odile", quoi: "wedding", texte: null, dit: true, quand: QUAND, settlement: ville })).toEqual({ ok: false, raison: "morte" });
  });

  it("sa vie avance d'abord jusqu'à aujourd'hui, avec ce que le personnage lui avait fait", () => {
    const s = ecrire(scene({ gestes: [[QUAND, "hurt", 2]] }), "illness", { quand: QUAND + 8 });
    expect(vie(s)).toMatchObject({ depuis: QUAND + 8, age: 42, gestes: [] });
    expect(vie(s).faits.some((f) => f.quoi === "injury" && f.cause === "you")).toBe(true);
    expect(vie(s).faits.at(-1)).toMatchObject({ saison: QUAND + 8, quoi: "illness", mj: true });
  });

  it("retiré dans la même saison, sa vie redevient ce qu'elle était ; les autres faits du MJ restent", () => {
    const s = ecrire(ecrire(scene(), "departure"), "wedding");
    const sans = retirerUnFaitDeVie(s, { id: "odile", saison: QUAND, quoi: "departure" })!;
    expect(vie(sans).depart).toEqual({ ...ODILE.depart, unie: true });
    const rien = retirerUnFaitDeVie(sans, { id: "odile", saison: QUAND, quoi: "wedding" })!;
    expect(vie(rien)).toMatchObject({ depart: ODILE.depart, faits: [] });
    expect(vie(rien).avantLeMj).toBeUndefined();
    expect(retirerUnFaitDeVie(rien, { id: "odile", saison: QUAND, quoi: "wedding" })).toBeNull();
  });

  it("ce que le moteur a tiré ne se retire pas, et une mort en jeu survit au retrait", () => {
    expect(retirerUnFaitDeVie(scene({ faits: [fait(QUAND, "ruin")] }), { id: "odile", saison: QUAND, quoi: "ruin" })).toBeNull();
    const s = ecrire(scene(), "ruin");
    const tuee: SceneState = { ...s, vies: { ...s.vies!, gens: [{ ...vie(s), depart: { ...vie(s).depart, sante: "dead" } }] } };
    expect(vie(retirerUnFaitDeVie(tuee, { id: "odile", saison: QUAND, quoi: "ruin" })!).depart).toEqual({ ...ODILE.depart, sante: "dead" });
  });

  it("réécrire le même fait change ses mots sans peser deux fois", () => {
    const s = ecrire(ecrire(scene(), "birth"), "birth", { texte: "Des jumeaux, dit-on." });
    expect(vie(s).depart.enfants).toBe(1);
    expect(vie(s).faits).toHaveLength(1);
  });

  it("ni noces ni naissance pour une personne mineure ou d'âge inconnu ; vies figées et personne inconnue refusées", () => {
    const essai = (s: SceneState, id = "odile") => ecrireUnFaitDeVie(s, { id, quoi: "wedding", texte: null, dit: true, quand: QUAND, settlement: ville });
    expect(essai(scene({ age: 15 }))).toEqual({ ok: false, raison: "mineure" });
    expect(essai(scene({ age: undefined }))).toEqual({ ok: false, raison: "mineure" });
    expect(essai(scene(), "personne")).toEqual({ ok: false, raison: "inconnue" });
    expect(essai({ ...scene(), vies: undefined })).toEqual({ ok: false, raison: "figees" });
  });

  it("se range et se relit sans perte ; au-delà de huit faits, ceux du MJ restent", () => {
    const s = ecrire(scene(), "ruin", { texte: "Le feu a pris l'auberge." });
    expect(zViesSuivies.parse(JSON.parse(JSON.stringify(rangerLesVies(s.vies!))))).toEqual(JSON.parse(JSON.stringify(s.vies)));
    const faits = garderLesFaits([fait(1, "ruin", { mj: true }), fait(2, "illness"), ...Array.from({ length: 8 }, (_, k) => fait(3 + k, "beg", { dit: false }))]);
    expect(faits).toHaveLength(8);
    expect(faits.slice(0, 2).map((f) => f.saison)).toEqual([1, 2]);
    expect(faits.at(-1)!.saison).toBe(10);
  });
});
