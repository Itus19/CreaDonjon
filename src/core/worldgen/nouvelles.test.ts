import { describe, expect, it } from "vitest";
import type { HistorySummary } from "../schemas/blocks/historySummary";
import { MONDE_ESSAI } from "./history/mondeEssai";
import {
  apprendreLesNouvelles,
  delaisPerimes,
  HEURES_DU_MESSAGE,
  etapesDesHeures,
  heuresDesNouvelles,
  HEURES_DE_DEPART,
  marquerLAnnonce,
  nouvelleAnnoncee,
  nouvellesEnAvance,
  phraseDeLaCorrection,
  phraseDeLaNouvelle,
  phraseDeLIgnorance,
  versionDeLaNouvelle,
  type DelaisDeNouvelles,
  type NouvelleSue,
} from "./nouvelles";
import type { AbstractWorld, WorldLink } from "./world";

/** V4-46 : trois villes sur une route, une île au bout d'une mer, une ville que rien ne relie. */
const site = (id: string) => ({ ...MONDE_ESSAI.sites[0]!, id, name: id.toUpperCase() });
const lien = (a: string, b: string, distanceKm: number, kind: WorldLink["kind"] = "road"): WorldLink => ({ a, b, distanceKm, kind, terrain: "grassland" });
const monde = { ...MONDE_ESSAI, sites: ["a", "b", "c", "ile", "perdue"].map(site), links: [lien("a", "b", 90), lien("b", "c", 90), lien("c", "ile", 100, "sea")], travelLinks: undefined } as AbstractWorld;

describe("le délai d'une nouvelle (V4-46)", () => {
  it("suit les routes et les mers, départ compris ; une ville hors du réseau n'apprend rien", () => {
    const h = heuresDesNouvelles(monde, "a");
    expect(h.get("a")).toBe(0);
    // 90 km à cheval : deux jours et des poussières, et un jour pour partir.
    expect(h.get("b")! - HEURES_DE_DEPART).toBeGreaterThan(36);
    expect(h.get("b")! - HEURES_DE_DEPART).toBeLessThan(72);
    expect(h.get("c")).toBeGreaterThan(h.get("b")!);
    expect(h.get("ile")).toBeGreaterThan(h.get("c")!);
    expect(h.has("perdue")).toBe(false);
    // Le même temps dans les deux sens.
    expect(heuresDesNouvelles(monde, "ile").get("a")).toBe(h.get("ile"));
  });

  it("s'allonge l'hiver, et quand la guerre ou l'épidémie coupe la route", () => {
    const calme = heuresDesNouvelles(monde, "a").get("b")!;
    expect(heuresDesNouvelles(monde, "a", { hiver: true }).get("b")!).toBeGreaterThan(calme);
    const present = (towns: unknown[], states: unknown[]) => ({ present: { towns, states, regions: [] } }) as unknown as HistorySummary;
    expect(heuresDesNouvelles(monde, "a", { resume: present([["b", null, [990, null, "epidemic:990:b"], 0]], []) }).get("b")!).toBeGreaterThan(calme);
    expect(heuresDesNouvelles(monde, "a", { resume: present([["b", null, [990, 992, "epidemic:990:b"], 0]], []) }).get("b")!).toBe(calme);
    const etat = monde.sites[0]!.stateId!;
    expect(heuresDesNouvelles(monde, "a", { resume: present([], [[etat, 0.5, "war:1"]]) }).get("b")!).toBeGreaterThan(calme);
  });

  it("de mage à mage, deux capitales se parlent dans la journée, même sans route ; le pays l'apprend ensuite (V4-344)", () => {
    const mages = new Set(["ile", "perdue"]);
    const h = heuresDesNouvelles(monde, "ile", { mages, hiver: true });
    expect(h.get("perdue")).toBe(HEURES_DU_MESSAGE);
    // Une ville sans mage attend le cavalier, depuis la capitale la plus proche.
    const sans = heuresDesNouvelles(monde, "a");
    const avec = heuresDesNouvelles(monde, "a", { mages: new Set(["a", "ile"]) });
    expect(avec.get("ile")).toBe(HEURES_DU_MESSAGE);
    expect(avec.get("c")!).toBeLessThan(sans.get("c")!);
    expect(avec.get("b")).toBe(sans.get("b"));
    // Un mage seul n'a personne à qui parler, et rien ne change sans mage.
    expect(heuresDesNouvelles(monde, "a", { mages: new Set(["a"]) })).toEqual(sans);
    expect(heuresDesNouvelles(monde, "b", { mages }).get("perdue")).toBe(sans.get("ile")! - sans.get("b")! + HEURES_DE_DEPART + HEURES_DU_MESSAGE);
  });

  it("se compte en étapes, et se relit en changeant de ville ou de mois", () => {
    expect(etapesDesHeures(0)).toBe(0);
    expect(etapesDesHeures(30)).toBe(1);
    expect(etapesDesHeures(24 + 36 * 5)).toBe(5);
    const d: DelaisDeNouvelles = { cityId: "A", week: 10, heures: {} };
    expect(delaisPerimes(d, "A", 12)).toBe(false);
    expect(delaisPerimes(d, "A", 14)).toBe(true);
    expect(delaisPerimes(d, "B", 10)).toBe(true);
  });
});

describe("la déformation d'une nouvelle (V4-46)", () => {
  const part = (etapes: number) => Array.from({ length: 400 }, (_, i) => versionDeLaNouvelle(`ev-${i}`, "ici", etapes)).filter((v) => v.version !== "fidele");

  it("croît avec la distance, et chaque nouvelle déformée sera corrigée", () => {
    expect(part(8).length).toBeGreaterThan(2 * part(1).length);
    for (const v of part(8)) expect(v.corrigeeApres).toBeGreaterThanOrEqual(1);
    expect(versionDeLaNouvelle("ev-3", "ici", 8)).toEqual(versionDeLaNouvelle("ev-3", "ici", 8));
  });

  it("se dit, puis se contredit", () => {
    const p = { ville: "Brume", phrase: "Le pain manque.", autreVille: "Orme" };
    expect(phraseDeLaNouvelle({ ...p, version: "fidele" })).toBe("Une rumeur arrive de Brume : « Le pain manque. »");
    expect(phraseDeLaNouvelle({ ...p, version: "mauvais_lieu" })).toContain("de Orme");
    expect(phraseDeLaCorrection({ ...p, version: "mauvais_lieu" })).toContain("c'est à Brume, et non à Orme");
    expect(phraseDeLaCorrection({ ...p, version: "exageree" })).toContain("exagéré");
  });
});

describe("arriver avant la nouvelle (V4-46)", () => {
  const fievre: NouvelleSue = { id: "ev-1", key: "epidemie", cityId: "A", ville: "Clairval", phrase: "Une fièvre court dans les quartiers pauvres.", heure: 1_000, dites: [] };
  const delais: DelaisDeNouvelles = { cityId: "B", week: 6, heures: { A: 80 } };
  const enAvance = (heure: number, sues = [fievre]) => nouvellesEnAvance({ sues, delais, cityId: "B", heure });

  it("la ville ne la sait qu'après son délai de route", () => {
    expect(enAvance(1_079)).toEqual([{ nouvelle: fievre, dans: 1 }]);
    expect(enAvance(1_080)).toEqual([]);
    expect(phraseDeLIgnorance(enAvance(1_030)[0]!)).toContain("avant 3 jours");
    // Une ville que rien ne relie ne l'apprendra que du personnage ; une ville hors de la carte ne dit rien.
    expect(nouvellesEnAvance({ sues: [fievre], delais: { ...delais, heures: { A: null } }, cityId: "B", heure: 1_500 })[0]!.dans).toBeNull();
    expect(nouvellesEnAvance({ sues: [fievre], delais: { ...delais, heures: {} }, cityId: "B", heure: 1_001 })).toEqual([]);
  });

  it("le personnage qui arrive avant elle peut l'annoncer, une seule fois par ville", () => {
    const avance = enAvance(1_010);
    for (const phrase of ["J'annonce à la salle qu'une fièvre court à Clairval.", "Je préviens l'aubergiste : la maladie est à Clairval", "« J'apporte des nouvelles », dis-je."]) expect(nouvelleAnnoncee(phrase, avance)?.nouvelle.id).toBe("ev-1");
    for (const phrase of ["Je commande une bière.", "Je ne dis rien de la fièvre.", "Que dit-on de Clairval ?"]) expect(nouvelleAnnoncee(phrase, avance)).toBeNull();
    expect(enAvance(1_010, marquerLAnnonce([fievre], "ev-1", "B"))).toEqual([]);
  });

  it("deux nouvelles : la plus précisément nommée l'emporte", () => {
    const foire: NouvelleSue = { ...fievre, id: "ev-2", key: "foire", phrase: "Une foire s'installe." };
    expect(nouvelleAnnoncee("Je raconte la foire de Clairval", enAvance(1_010, [fievre, foire]))?.nouvelle.id).toBe("ev-2");
  });

  it("le personnage retient les nouvelles fraîches, une fois chacune", () => {
    expect(apprendreLesNouvelles([fievre], [fievre, { ...fievre, id: "ev-9" }], 1_200).map((n) => n.id)).toEqual(["ev-1", "ev-9"]);
    expect(apprendreLesNouvelles([fievre], [], 10_000)).toEqual([]);
  });
});
