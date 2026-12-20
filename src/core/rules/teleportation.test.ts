import { describe, expect, it } from "vitest";
import type { PlanFurniture, SpacePlan } from "../worldgen/spacePlan";
import { distance } from "./geometry";
import { arriveeDansLaPiece, butDeTeleportation, placeDeLaPousseeLibre, compagnonsDuVoyage, compagnonsNommes, issueDArriveeOccupee, lireTeleportation, placesDesCompagnons, verifierEchange, verifierTeleportation, vuDansLaPiece, zonesApresEchange, zonesApresTeleportation } from "./teleportation";

const glyph = { char: "#", ink: "#888", ground: "#222" };
const mur = (id: string, x: number, y: number, w: number, d: number): PlanFurniture => ({ id, landmark: id, x, y, w, d, blocksSight: true, cover: "total", glyph });
const salle: SpacePlan = { width: 20, depth: 10, exits: [], furniture: [], unplaced: [] };

describe("V4-113 (brique C12) — la téléportation vers un point choisi sur le plan de la table", () => {
  const depuis = { x: 5, y: 5 };
  it("accepte un espace libre, vu, à la portée", () => {
    expect(verifierTeleportation({ depuis, vers: { x: 11, y: 5 }, porteeM: 9, autres: [{ x: 6.5, y: 5 }], voit: true })).toBeNull();
  });
  it("refuse au-delà de la portée", () => {
    expect(verifierTeleportation({ depuis, vers: { x: 15, y: 5 }, porteeM: 9, autres: [], voit: true })).toBe("too_far");
  });
  it("refuse un espace occupé par une autre créature", () => {
    expect(verifierTeleportation({ depuis, vers: { x: 8, y: 5 }, porteeM: 9, autres: [{ x: 8.5, y: 5 }], voit: true })).toBe("occupied");
  });
  it("refuse un point que le personnage ne voit pas", () => {
    expect(verifierTeleportation({ depuis, vers: { x: 8, y: 5 }, porteeM: 9, autres: [], voit: false })).toBe("unseen");
  });
});

describe("V4-113 (brique C12) — la téléportation en solo, dans le plan de la pièce", () => {
  it("près d'une créature : la place libre vue la plus proche d'elle, à la portée", () => {
    const at = { pj: { x: 2.25, y: 5.25 }, garde: { x: 9.75, y: 5.25 } };
    const p = arriveeDansLaPiece({ plan: salle, at, moiId: "pj", porteeM: 9, vise: { pres: at.garde } })!;
    expect(distance(p, at.pj)).toBeLessThanOrEqual(9);
    expect(distance(p, at.garde)).toBeLessThanOrEqual(1.6);
    expect(distance(p, at.garde)).toBeGreaterThan(0.5);
  });
  it("loin des menaces : la place vue qui s'en écarte le plus, sans dépasser la portée", () => {
    const at = { pj: { x: 10.25, y: 5.25 }, orc: { x: 11.75, y: 5.25 } };
    const p = arriveeDansLaPiece({ plan: salle, at, moiId: "pj", porteeM: 9, vise: { loinDe: [at.orc] } })!;
    expect(distance(p, at.pj)).toBeLessThanOrEqual(9.01);
    expect(distance(p, at.orc)).toBeGreaterThan(8);
  });
  it("jamais derrière un mur qui cache la vue", () => {
    const cloison = { ...salle, furniture: [mur("une cloison", 6, 0, 1, 10)] };
    const at = { pj: { x: 2.25, y: 5.25 }, garde: { x: 9.75, y: 5.25 } };
    const p = arriveeDansLaPiece({ plan: cloison, at, moiId: "pj", porteeM: 9, vise: { pres: at.garde } });
    expect(p === null || p.x < 6).toBe(true);
  });
  it("sans position, rien", () => {
    expect(arriveeDansLaPiece({ plan: salle, at: {}, moiId: "pj", porteeM: 9, vise: { loinDe: [] } })).toBeNull();
  });
});

describe("V4-113 (brique C12) — sans plan, par les zones", () => {
  it("loin : 9 m font quitter le contact, et passer de proche à loin", () => {
    expect(zonesApresTeleportation({ orc: "engaged", archer: "near", mage: "far" }, 9, { loinDe: ["orc", "archer", "mage"] })).toEqual({ orc: "near", archer: "far", mage: "far" });
  });
  it("près d'une créature : au contact d'elle ; celles qu'on quitte passent à proche, les autres ne bougent pas", () => {
    expect(zonesApresTeleportation({ orc: "engaged", archer: "near", mage: "far" }, 9, { pres: "archer" })).toEqual({ orc: "near", archer: "engaged", mage: "far" });
  });
  it("près d'une créature trop loin pour la portée : elle se rapproche seulement d'un cran", () => {
    expect(zonesApresTeleportation({ mage: "far" }, 9, { pres: "mage" })).toEqual({ mage: "near" });
  });
});

describe("V4-113 — la phrase du solo qui fait se téléporter", () => {
  const presents = [
    { id: "g1", nom: "Garde du pont" },
    { id: "a1", nom: "Ysolde" },
  ];
  it("ne lit rien sans verbe de téléportation", () => {
    expect(lireTeleportation("je m'approche du garde", presents)).toBeNull();
    expect(lireTeleportation("j'attaque Ysolde", presents)).toBeNull();
  });
  it("près d'une personne présente nommée", () => {
    expect(lireTeleportation("Je me téléporte près d'Ysolde", presents)).toEqual({ pres: "a1" });
    expect(lireTeleportation("je me teleporte derrière le garde", presents)).toEqual({ pres: "g1" });
  });
  it("loin, à l'écart, ou sans but nommé : loin des menaces", () => {
    expect(lireTeleportation("je me téléporte loin d'eux", presents)).toEqual({ loin: true });
    expect(lireTeleportation("je me téléporte à l'écart du garde", presents)).toEqual({ loin: true });
    expect(lireTeleportation("téléporte-moi hors de portée", presents)).toEqual({ loin: true });
    expect(lireTeleportation("j'utilise mes entrechats dimensionnels", presents)).toEqual({ loin: true });
  });
});

describe("V4-133 — un point du plan de la pièce est-il vu ? (les murs coupent la vue)", () => {
  it("vu à découvert, pas derrière une cloison, pas hors de la pièce", () => {
    const cloison = { ...salle, furniture: [mur("une cloison", 6, 0, 1, 10)] };
    expect(vuDansLaPiece(cloison, { x: 2, y: 5 }, { x: 4, y: 5 })).toBe(true);
    expect(vuDansLaPiece(cloison, { x: 2, y: 5 }, { x: 9, y: 5 })).toBe(false);
    expect(vuDansLaPiece(salle, { x: 2, y: 5 }, { x: 25, y: 5 })).toBe(false);
  });
});

describe("V4-113 (brique C12) — un lieu décrit, l'échange de places, les compagnons", () => {
  const depuis = { x: 5, y: 5 };
  it("Porte dimensionnelle : un lieu décrit n'a pas à être vu", () => {
    expect(verifierTeleportation({ depuis, vers: { x: 12, y: 5 }, porteeM: 150, autres: [], voit: false, decrit: true })).toBeNull();
  });
  it("Porte dimensionnelle : arriver dans un espace occupé fait échouer, 4d6 de force pour chacun", () => {
    expect(verifierTeleportation({ depuis, vers: { x: 8, y: 5 }, porteeM: 150, autres: [{ x: 8.5, y: 5 }], voit: false, decrit: true })).toBe("occupied");
    expect(issueDArriveeOccupee("described")).toEqual({ echec: true, degats: "4d6", type: "force" });
    expect(issueDArriveeOccupee("seen")).toEqual({ echec: true, degats: null, type: null });
  });
  it("Foulée brumeuse : 9 m au plus, vers un point vu", () => {
    expect(verifierTeleportation({ depuis, vers: { x: 13.9, y: 5 }, porteeM: 9, autres: [], voit: true })).toBeNull();
    expect(verifierTeleportation({ depuis, vers: { x: 14.5, y: 5 }, porteeM: 9, autres: [], voit: true })).toBe("too_far");
  });
  it("échange de places : l'autre créature à portée et vue", () => {
    expect(verifierEchange({ depuis, autre: { x: 12, y: 5 }, porteeM: 9, voit: true })).toBeNull();
    expect(verifierEchange({ depuis, autre: { x: 15, y: 5 }, porteeM: 9, voit: true })).toBe("too_far");
    expect(verifierEchange({ depuis, autre: { x: 12, y: 5 }, porteeM: 9, voit: false })).toBe("unseen");
  });
  it("les compagnons : les créatures à 1,5 m au plus, les plus proches d'abord, sans dépasser le nombre", () => {
    const at = { pj: { x: 5, y: 5 }, ysolde: { x: 6.5, y: 5 }, garde: { x: 5, y: 6.2 }, loin: { x: 10, y: 5 } };
    expect(compagnonsDuVoyage(at, "pj", ["ysolde", "garde", "loin"], 1)).toEqual(["garde"]);
    expect(compagnonsDuVoyage(at, "pj", ["ysolde", "garde", "loin"], 5)).toEqual(["garde", "ysolde"]);
  });
  it("les compagnons arrivent dans des espaces libres au contact de l'arrivée, chacun le sien", () => {
    const at = { pj: { x: 2.25, y: 5.25 }, ysolde: { x: 3.75, y: 5.25 }, garde: { x: 2.25, y: 6.75 } };
    const arrivee = { x: 12.25, y: 5.25 };
    const places = placesDesCompagnons({ plan: salle, at, moiId: "pj", arrivee, compagnons: ["ysolde", "garde"] })!;
    expect(Object.keys(places).sort()).toEqual(["garde", "ysolde"]);
    for (const q of Object.values(places)) {
      expect(distance(q, arrivee)).toBeLessThanOrEqual(1.6);
      expect(distance(q, arrivee)).toBeGreaterThan(0.9);
    }
    expect(distance(places.ysolde!, places.garde!)).toBeGreaterThan(0.9);
  });
  it("sans place pour un compagnon, null : la table tranche", () => {
    const etroit: SpacePlan = { width: 1.5, depth: 1.5, exits: [], furniture: [], unplaced: [] };
    expect(placesDesCompagnons({ plan: etroit, at: { pj: { x: 0.75, y: 0.75 } }, moiId: "pj", arrivee: { x: 0.75, y: 0.75 }, compagnons: ["a", "b", "c", "d", "e"] })).toBeNull();
  });
  it("sans plan, l'échange : les créatures au contact du personnage le quittent, l'autre garde sa zone", () => {
    expect(zonesApresEchange({ orc: "engaged", ysolde: "near", mage: "far" }, "ysolde")).toEqual({ orc: "near", ysolde: "near", mage: "far" });
  });
  it("la phrase d'un sort qui téléporte se lit sans verbe (« Foulée brumeuse près d'Ysolde »)", () => {
    const presents = [{ id: "a1", nom: "Ysolde" }];
    expect(butDeTeleportation("je lance foulée brumeuse près d'Ysolde", presents)).toEqual({ pres: "a1" });
    expect(butDeTeleportation("je lance foulée brumeuse", presents)).toEqual({ loin: true });
  });
});

describe("V4-113 — les compagnons nommés dans la phrase (« avec Ysolde », « j'emmène le garde »)", () => {
  const presents = [
    { id: "g1", nom: "Garde du pont" },
    { id: "a1", nom: "Ysolde" },
  ];
  it("seuls les présents nommés après « avec » ou « emmène »", () => {
    expect(compagnonsNommes("je franchis la porte dimensionnelle avec Ysolde", presents)).toEqual(["a1"]);
    expect(compagnonsNommes("j'emmène le garde et Ysolde loin d'ici", presents)).toEqual(["g1", "a1"]);
  });
  it("un nom sans « avec » n'emmène personne (« près d'Ysolde » est un but)", () => {
    expect(compagnonsNommes("je me téléporte près d'Ysolde", presents)).toEqual([]);
  });
});

describe("V4-197 (Poussée télékinétique) — en solo, la phrase choisit où va la créature poussée", () => {
  const at = { pj: { x: 2.25, y: 5.25 }, orc: { x: 3.75, y: 5.25 }, gobelin: { x: 5.25, y: 8.25 } };
  const presents = [
    { id: "pj", nom: "Lin" },
    { id: "orc", nom: "l'orc" },
    { id: "gobelin", nom: "le gobelin" },
  ];
  it("vers une créature nommée : une place libre près d'elle, à la portée de la poussée depuis la cible", () => {
    const p = placeDeLaPousseeLibre({ plan: salle, at, cibleId: "orc", moiId: "pj", metres: 3, text: "je projette l'orc sur le gobelin", presents })!;
    expect(distance(p, at.orc)).toBeLessThanOrEqual(3.01);
    expect(distance(p, at.gobelin)).toBeLessThan(distance(at.orc, at.gobelin));
  });
  it("« vers moi » : la cible vient près du personnage", () => {
    const loin = { ...at, orc: { x: 5.25, y: 5.25 } };
    const p = placeDeLaPousseeLibre({ plan: salle, at: loin, cibleId: "orc", moiId: "pj", metres: 3, text: "je l'attire vers moi", presents })!;
    expect(distance(p, loin.pj)).toBeLessThan(distance(loin.orc, loin.pj));
  });
  it("la cible elle-même n'est jamais le but, et sans but nommé, rien (la poussée par défaut s'applique)", () => {
    expect(placeDeLaPousseeLibre({ plan: salle, at, cibleId: "orc", moiId: "pj", metres: 3, text: "je repousse l'orc", presents })).toBeNull();
    expect(placeDeLaPousseeLibre({ plan: salle, at, cibleId: "orc", moiId: "pj", metres: 3, text: "", presents })).toBeNull();
  });
});
