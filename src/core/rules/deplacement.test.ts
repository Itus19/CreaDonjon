import { describe, expect, it } from "vitest";
import {
  allureDuTexte,
  placePourLElan,
  obstacleDuSaut,
  chuteDuVol,
  etatDeVolApres,
  sautALaTable,
  atterrissageDuSaut,
  coutParMetre,
  elanDuSaut,
  espaceDifficilePour,
  metresPourUnReste,
  peutTraverser,
  porteeDuSaut,
  rayonDeLEspace,
  surcoutDeLAllure,
  terrainDifficileDuLieu,
  terrainPourLePas,
  tombeEnVol,
  vitesseDeLAllure,
  type Allure,
} from "./deplacement";
import { feetToPlanMetres } from "./geometry";
import { stepToward } from "./npcPlanMoves";
import type { SpacePlan } from "../worldgen/spacePlan";

const LEXIQUE = {
  escalade: ["je grimpe", "j'escalade", "grimper"],
  nage: ["je nage", "nager"],
  vol: ["je vole", "voler"],
  saut: ["je saute", "sauter", "bondis"],
};

const marche: Allure = { mode: "marche", aTerre: false, traine: false, vitesses: {} };

describe("V4-91 — le coût d'un mètre (SRD : Escalade, Nage, Reptation, Terrain difficile)", () => {
  it("à pied, en terrain ordinaire, un mètre coûte un mètre", () => {
    expect(coutParMetre(marche, 1)).toBe(1);
  });

  it("avec 9 m de vitesse, un personnage grimpe 4,5 m ; avec une vitesse d'escalade, 9 m", () => {
    const grimpe: Allure = { ...marche, mode: "escalade" };
    expect(metresPourUnReste(9, grimpe, 1)).toBe(4.5);
    const araignee: Allure = { ...grimpe, vitesses: { climb: 9 } };
    expect(metresPourUnReste(vitesseDeLAllure(araignee, 9), araignee, 1)).toBe(9);
  });

  it("nager coûte double, sauf vitesse de nage ; voler ne coûte rien de plus", () => {
    expect(coutParMetre({ ...marche, mode: "nage" }, 1)).toBe(2);
    expect(coutParMetre({ ...marche, mode: "nage", vitesses: { swim: 6 } }, 1)).toBe(1);
    expect(coutParMetre({ ...marche, mode: "vol", vitesses: { fly: 18 } }, 1)).toBe(1);
  });

  it("ramper en terrain difficile coûte trois mètres par mètre (les surcoûts se cumulent)", () => {
    const rampe: Allure = { ...marche, aTerre: true };
    expect(coutParMetre(rampe, 2)).toBe(3);
    expect(metresPourUnReste(9, rampe, 2)).toBe(3);
  });

  it("grimper en traînant une prise, en terrain difficile : quatre mètres par mètre", () => {
    expect(surcoutDeLAllure({ ...marche, mode: "escalade", traine: true })).toBe(2);
    expect(coutParMetre({ ...marche, mode: "escalade", traine: true }, 2)).toBe(4);
  });

  it("un terrain plus lent que difficile (Mur d'épines, facteur 4) garde son facteur, les surcoûts de l'allure s'y ajoutent", () => {
    expect(coutParMetre(marche, 4)).toBe(4);
    expect(coutParMetre({ ...marche, aTerre: true }, 4)).toBe(5);
  });

  it("un vol à terre ne vole pas : sans vitesse de vol, l'allure « vol » se joue à pied", () => {
    expect(vitesseDeLAllure({ ...marche, mode: "vol" }, 9)).toBe(9);
    expect(vitesseDeLAllure({ ...marche, mode: "vol", vitesses: { fly: 18 } }, 9)).toBe(18);
  });
});

describe("V4-91 — le saut (SRD : Saut en longueur, Saut en hauteur)", () => {
  // La fiche donne le saut en pieds (`sheet.jump`) : Force 14 → 14 pieds en longueur, 3 + 2 = 5 en hauteur.
  const force14 = { long: 14, high: 5 };

  it("Force 14 avec élan : 14 pieds, soit 4,2 m ; sans élan, la moitié", () => {
    expect(porteeDuSaut({ saut: force14, genre: "longueur", elan: true })).toBe(feetToPlanMetres(14));
    expect(porteeDuSaut({ saut: force14, genre: "longueur", elan: true })).toBe(4.2);
    expect(porteeDuSaut({ saut: force14, genre: "longueur", elan: false })).toBe(2.1);
  });

  it("en hauteur : 90 cm + 30 cm par point de modificateur, moitié sans élan", () => {
    expect(porteeDuSaut({ saut: force14, genre: "hauteur", elan: true })).toBe(1.5);
    expect(porteeDuSaut({ saut: force14, genre: "hauteur", elan: false })).toBe(0.75);
  });

  it("l'élan : 3 m déjà courus ce tour, ou pris exprès s'il reste de quoi", () => {
    expect(elanDuSaut({ dejaParcouru: 4, demandeElan: false, reste: 5, saut: 4.2 })).toEqual({ elan: true, coutElan: 0 });
    expect(elanDuSaut({ dejaParcouru: 0, demandeElan: true, reste: 9, saut: 4.2 })).toEqual({ elan: true, coutElan: 3 });
    expect(elanDuSaut({ dejaParcouru: 0, demandeElan: true, reste: 5, saut: 4.2 })).toEqual({ elan: false, coutElan: 0 });
    expect(elanDuSaut({ dejaParcouru: 1, demandeElan: false, reste: 9, saut: 4.2 })).toEqual({ elan: false, coutElan: 0 });
  });
});

describe("V4-91 — le vol (SRD : Vol, Vol stationnaire)", () => {
  it("à terre, neutralisé ou sans vitesse de vol, une créature qui vole tombe, sauf en vol stationnaire", () => {
    expect(tombeEnVol({ enVol: true, stationnaire: false, aTerre: true, neutralise: false, vitesseVol: 18 })).toBe(true);
    expect(tombeEnVol({ enVol: true, stationnaire: false, aTerre: false, neutralise: true, vitesseVol: 18 })).toBe(true);
    expect(tombeEnVol({ enVol: true, stationnaire: false, aTerre: false, neutralise: false, vitesseVol: 0 })).toBe(true);
    expect(tombeEnVol({ enVol: true, stationnaire: true, aTerre: true, neutralise: true, vitesseVol: 0 })).toBe(false);
    expect(tombeEnVol({ enVol: true, stationnaire: false, aTerre: false, neutralise: false, vitesseVol: 18 })).toBe(false);
    expect(tombeEnVol({ enVol: false, stationnaire: false, aTerre: true, neutralise: true, vitesseVol: 0 })).toBe(false);
  });
});

describe("V4-91 — traverser l'espace d'une créature (SRD : Se déplacer au milieu d'autres créatures)", () => {
  it("un allié, un neutralisé, une très petite créature, ou deux crans d'écart : on passe", () => {
    expect(peutTraverser({ soi: "medium", autre: "medium", allie: true, neutralise: false })).toBe(true);
    expect(peutTraverser({ soi: "medium", autre: "medium", allie: false, neutralise: true })).toBe(true);
    expect(peutTraverser({ soi: "medium", autre: "tiny", allie: false, neutralise: false })).toBe(true);
    expect(peutTraverser({ soi: "medium", autre: "huge", allie: false, neutralise: false })).toBe(true);
    expect(peutTraverser({ soi: "medium", autre: "large", allie: false, neutralise: false })).toBe(false);
    expect(peutTraverser({ soi: "small", autre: "medium", allie: false, neutralise: false })).toBe(false);
  });

  it("l'espace d'une autre créature est un terrain difficile, sauf alliée ou très petite", () => {
    expect(espaceDifficilePour({ autre: "medium", allie: false })).toBe(true);
    expect(espaceDifficilePour({ autre: "medium", allie: true })).toBe(false);
    expect(espaceDifficilePour({ autre: "tiny", allie: false })).toBe(false);
  });

  it("l'espace sur le plan : un demi-mètre pour une créature Moyenne, à l'échelle de son côté", () => {
    expect(rayonDeLEspace("medium")).toBe(0.5);
    expect(rayonDeLEspace("large")).toBe(1);
    expect(rayonDeLEspace("tiny")).toBe(0.25);
  });
});

describe("V4-91 — l'allure lue dans la phrase, le terrain du lieu", () => {
  it("lit grimper, nager, voler, sauter ; rien d'autre", () => {
    expect(allureDuTexte("Je grimpe vers la galerie", LEXIQUE)).toBe("escalade");
    expect(allureDuTexte("je nage jusqu'au quai", LEXIQUE)).toBe("nage");
    expect(allureDuTexte("Je saute par-dessus la table", LEXIQUE)).toBe("saut");
    expect(allureDuTexte("je vole vers le garde", LEXIQUE)).toBe("vol");
    expect(allureDuTexte("je m'approche du comptoir", LEXIQUE)).toBeNull();
  });

  it("un marais, un éboulis, la neige dehors : terrain difficile ; une salle commune, non", () => {
    const mots = ["marais", "eboulis", "broussailles"];
    expect(terrainDifficileDuLieu({ noms: ["Le Marais des Pendus"], mots, neigeDehors: false })).toBe(true);
    expect(terrainDifficileDuLieu({ noms: ["La salle commune"], mots, neigeDehors: false })).toBe(false);
    expect(terrainDifficileDuLieu({ noms: ["La place"], mots, neigeDehors: true })).toBe(true);
  });
});

describe("V4-91 — le pas sur le plan, avec le terrain", () => {
  const salle: SpacePlan = { width: 12, depth: 6, exits: [], furniture: [], unplaced: [] };
  const at = { pj: { x: 0.25, y: 3.25 } };

  it("avec 9 m de vitesse, il grimpe 4,5 m ; avec une vitesse d'escalade, 9 m", () => {
    const grimpe = terrainPourLePas({ allure: { ...marche, mode: "escalade" }, soi: "medium", autres: [], lieuDifficile: false });
    const pas = stepToward(salle, at, "pj", { x: 11.75, y: 3.25 }, 9, grimpe)!;
    expect(pas.longueur).toBe(4.5);
    expect(pas.metres).toBe(9);
    const araignee = terrainPourLePas({ allure: { ...marche, mode: "escalade", vitesses: { climb: 9 } }, soi: "medium", autres: [], lieuDifficile: false });
    expect(stepToward(salle, at, "pj", { x: 11.75, y: 3.25 }, 9, araignee)!.longueur).toBe(9);
  });

  it("à terre, dans un marais : trois mètres de mouvement par mètre", () => {
    const t = terrainPourLePas({ allure: { ...marche, aTerre: true }, soi: "medium", autres: [], lieuDifficile: true });
    expect(stepToward(salle, at, "pj", { x: 11.75, y: 3.25 }, 9, t)!.longueur).toBe(3);
  });

  it("un ennemi de même taille barre son espace ; un allié le laisse passer, à coût normal", () => {
    const ennemi = { point: { x: 3.25, y: 3.25 }, taille: "medium" as const, allie: false, neutralise: false };
    const contre = terrainPourLePas({ allure: marche, soi: "medium", autres: [ennemi], lieuDifficile: false });
    expect(contre.bloque?.({ x: 3.25, y: 3.25 })).toBe(true);
    const allie = terrainPourLePas({ allure: marche, soi: "medium", autres: [{ ...ennemi, allie: true }], lieuDifficile: false });
    expect(allie.bloque).toBeUndefined();
    expect(allie.facteur?.({ x: 3.25, y: 3.25 })).toBe(1);
    // Un ogre (Grand) devant un halfelin (Petit) : deux crans, on passe, mais en terrain difficile.
    const ogre = terrainPourLePas({ allure: marche, soi: "small", autres: [{ ...ennemi, taille: "large" }], lieuDifficile: false });
    expect(ogre.bloque).toBeUndefined();
    expect(ogre.facteur?.({ x: 3.25, y: 3.25 })).toBe(2);
  });

  it("V4-181 — sous Forme gazeuse, aucun espace ne le barre", () => {
    const ennemi = { point: { x: 3.25, y: 3.25 }, taille: "medium" as const, allie: false, neutralise: false };
    expect(terrainPourLePas({ allure: marche, soi: "medium", autres: [ennemi], lieuDifficile: false, penetre: true }).bloque).toBeUndefined();
  });
});

describe("V4-91 — où retombe un saut sur le plan", () => {
  const glyph = { char: "=", ink: "#a0703c", ground: "#2b1d12" };
  const table = { id: "une-table-1", landmark: "une table", x: 2, y: 2, w: 1, d: 2, blocksSight: false, cover: "half" as const, glyph };
  const salle: SpacePlan = { width: 8, depth: 6, exits: [], furniture: [table], unplaced: [] };
  const at = { pj: { x: 1.25, y: 2.75 } };

  it("par-dessus une table d'un mètre : la place libre la plus proche de l'autre côté", () => {
    const r = atterrissageDuSaut({ plan: salle, at, actorId: "pj", portee: 4.2, parDessus: [table] });
    expect(r && "point" in r ? r.point.x : 0).toBeGreaterThan(3);
    expect(r && "point" in r ? r.metres : 0).toBeLessThanOrEqual(4.2);
  });

  it("trop court : il dit la longueur qu'il aurait fallu", () => {
    const r = atterrissageDuSaut({ plan: salle, at, actorId: "pj", portee: 1, parDessus: [table] });
    expect(r).toEqual({ trop: 2 });
  });

  it("vers un point : en ligne droite, s'il est à portée", () => {
    expect(atterrissageDuSaut({ plan: salle, at, actorId: "pj", portee: 4.2, vers: { x: 4.25, y: 2.75 } })).toEqual({ point: { x: 4.25, y: 2.75 }, metres: 3 });
    expect(atterrissageDuSaut({ plan: salle, at, actorId: "pj", portee: 2.1, vers: { x: 4.25, y: 2.75 } })).toEqual({ trop: 3 });
  });
});

describe("V4-182 — le saut à la table (glisser le jeton, la portée vérifiée)", () => {
  // Force 15 : 15 pieds en longueur (4,5 m avec élan, 2,1 m sans), 5 pieds en hauteur (1,5 m avec élan).
  const saut = { long: 15, high: 5 };
  it("en longueur avec élan déjà couru : coûte la distance franchie, sans surcoût de terrain", () => {
    expect(sautALaTable({ saut, genre: "longueur", demandeElan: false, dejaParcouru: 3, reste: 6, horizontal: 4 })).toEqual({ ok: true, cout: 4, elan: true, portee: 4.5 });
  });
  it("sans élan, la moitié ; au-delà, refusé avec la portée", () => {
    const r = sautALaTable({ saut, genre: "longueur", demandeElan: false, dejaParcouru: 0, reste: 9, horizontal: 3 });
    expect(r.ok).toBe(false);
    expect(r.portee).toBeLessThan(3);
  });
  it("l'élan demandé se paie 3 m quand il n'a pas encore été couru", () => {
    expect(sautALaTable({ saut, genre: "longueur", demandeElan: true, dejaParcouru: 0, reste: 9, horizontal: 4 })).toEqual({ ok: true, cout: 7, elan: true, portee: 4.5 });
  });
  it("en hauteur : chaque mètre franchi se paie, en plus du pas", () => {
    expect(sautALaTable({ saut, genre: "hauteur", demandeElan: false, dejaParcouru: 3, reste: 9, horizontal: 1 })).toEqual({ ok: true, cout: 2.5, elan: true, portee: 1.5 });
  });
});

describe("V4-182 — être en vol, et tomber (SRD : Vol ; Chute)", () => {
  const lexique = { vol: ["je vole", "je m'envole"], escalade: ["je grimpe"] };
  const atterrir = ["j'atterris", "je me pose"];
  it("« je m'envole à 6 m » le met en l'air à 6 m ; sans hauteur dite, au ras du sol (0 m)", () => {
    expect(etatDeVolApres({ texte: "je m'envole à 6 m vers la tour", avant: null, vitesseVol: 18, lexique, atterrir })).toEqual({ metres: 6 });
    expect(etatDeVolApres({ texte: "je vole vers la porte", avant: null, vitesseVol: 18, lexique, atterrir })).toEqual({ metres: 0 });
  });
  it("sans vitesse de vol, il ne s'envole pas ; il garde sa hauteur d'un tour à l'autre, se pose en le disant ou en grimpant", () => {
    expect(etatDeVolApres({ texte: "je vole", avant: null, vitesseVol: 0, lexique, atterrir })).toBeNull();
    expect(etatDeVolApres({ texte: "je frappe le gobelin", avant: { metres: 6 }, vitesseVol: 18, lexique, atterrir })).toEqual({ metres: 6 });
    expect(etatDeVolApres({ texte: "je me pose près du puits", avant: { metres: 6 }, vitesseVol: 18, lexique, atterrir })).toBeNull();
    expect(etatDeVolApres({ texte: "je grimpe au mur", avant: { metres: 6 }, vitesseVol: 18, lexique, atterrir })).toBeNull();
  });
  it("à terre ou neutralisé en l'air, il tombe de sa hauteur ; debout, non", () => {
    expect(chuteDuVol({ enVol: { metres: 6 }, etats: ["prone"], vitesseVol: 18 })).toBe(6);
    expect(chuteDuVol({ enVol: { metres: 9 }, etats: ["unconscious"], vitesseVol: 18 })).toBe(9);
    expect(chuteDuVol({ enVol: { metres: 6 }, etats: [], vitesseVol: 18 })).toBeNull();
    expect(chuteDuVol({ enVol: null, etats: ["prone"], vitesseVol: 18 })).toBeNull();
    // Sa vitesse de vol tombée à rien (une Forme sauvage qui finit) : il tombe aussi.
    expect(chuteDuVol({ enVol: { metres: 3 }, etats: [], vitesseVol: 0 })).toBe(3);
  });
});

describe("V4-182 — un obstacle bas sur un saut en longueur (SRD : Saut en longueur, option du MJ)", () => {
  it("une table (0,8 m) sur un saut de 4,5 m : test d'Athlétisme ; une armoire (2 m) : trop haute ; hauteur inconnue : libre", () => {
    expect(obstacleDuSaut({ hauteur: 0.8, longueur: 4.5 })).toBe("test");
    expect(obstacleDuSaut({ hauteur: 2, longueur: 4.5 })).toBe("trop_haut");
    expect(obstacleDuSaut({ hauteur: null, longueur: 4.5 })).toBe("libre");
  });
});

describe("V4-182 — la place de prendre son élan (3 m derrière, à l'opposé du saut)", () => {
  const glyph = { char: "#", ink: "#000000", ground: "#000000" };
  const salle = { width: 10, depth: 4, exits: [], furniture: [{ id: "a", landmark: "une armoire", x: 1, y: 0, w: 1, d: 4, blocksSight: false, cover: "half" as const, glyph }], unplaced: [] };
  it("dos au mur : pas d'élan ; avec 3 m libres derrière : élan", () => {
    expect(placePourLElan({ plan: salle, depart: { x: 1.5 + 1, y: 2 }, vers: { x: 6, y: 2 } })).toBe(false);
    expect(placePourLElan({ plan: salle, depart: { x: 6, y: 2 }, vers: { x: 9, y: 2 } })).toBe(true);
    expect(placePourLElan({ plan: { ...salle, furniture: [] }, depart: { x: 1, y: 2 }, vers: { x: 5, y: 2 } })).toBe(false);
  });
});
