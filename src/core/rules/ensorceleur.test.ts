import { describe, expect, it } from "vitest";
import {
  METAMAGIES,
  coutDesMetamagies,
  creationEmplacement,
  metamagieApplicable,
  metamagiesDansLaPhrase,
  metamagiesMax,
  optionsDeMetamagieConnues,
  pointsDUnEmplacement,
  relancesRenforcees,
  restaurationEnsorcelee,
  typeTransmuteDansLaPhrase,
  conversionDemandee,
  creationDemandee,
} from "./ensorceleur";

const boule = { genre: "save", rangeM: 45, touch: false, damage: true, damageTypes: ["fire"], durationRounds: null, castingAction: "action", components: ["V", "S", "M"], upcastAddsTarget: false } as const;

describe("Métamagie : le catalogue (SRD 5.2.1)", () => {
  it("compte dix options, Accéléré et Intensifié à 2 points, les autres à 1", () => {
    expect(METAMAGIES).toHaveLength(10);
    expect(METAMAGIES.filter((m) => m.cout === 2).map((m) => m.id).sort()).toEqual(["heightened", "quickened"]);
  });
  it("2 options au niveau 2, 4 au niveau 10, 6 au niveau 17", () => {
    expect(optionsDeMetamagieConnues(1)).toBe(0);
    expect(optionsDeMetamagieConnues(2)).toBe(2);
    expect(optionsDeMetamagieConnues(10)).toBe(4);
    expect(optionsDeMetamagieConnues(17)).toBe(6);
  });
});

describe("metamagiesDansLaPhrase", () => {
  it("lit les options nommées dans la phrase du joueur", () => {
    expect(metamagiesDansLaPhrase("je lance une boule de feu accélérée")).toEqual(["quickened"]);
    expect(metamagiesDansLaPhrase("trait de feu ciblé, et renforcé")).toEqual(["empowered", "seeking"]);
    expect(metamagiesDansLaPhrase("un sort subtil de charme-personne jumelé")).toEqual(["subtle", "twinned"]);
    expect(metamagiesDansLaPhrase("boule de feu prudente")).toEqual(["careful"]);
    expect(metamagiesDansLaPhrase("une boule de feu transmutée en froid")).toEqual(["transmuted"]);
    expect(metamagiesDansLaPhrase("j'intensifie mon sort, à distance doublée, étendu")).toEqual(["distant", "extended", "heightened"]);
  });
  it("ne voit rien dans une phrase ordinaire", () => {
    expect(metamagiesDansLaPhrase("je lance une boule de feu sur les gobelins")).toEqual([]);
  });
});

describe("metamagieApplicable", () => {
  it("Prudent et Intensifié demandent une sauvegarde ; Ciblé une attaque", () => {
    expect(metamagieApplicable("careful", boule)).toBe(true);
    expect(metamagieApplicable("heightened", boule)).toBe(true);
    expect(metamagieApplicable("seeking", boule)).toBe(false);
    expect(metamagieApplicable("seeking", { ...boule, genre: "attack" })).toBe(true);
  });
  it("Renforcé et Transmuté demandent des dégâts, Transmuté d'un type de la liste", () => {
    expect(metamagieApplicable("empowered", { ...boule, damage: false })).toBe(false);
    expect(metamagieApplicable("transmuted", boule)).toBe(true);
    expect(metamagieApplicable("transmuted", { ...boule, damageTypes: ["force"] })).toBe(false);
  });
  it("Accéléré : un temps d'incantation d'une action ; Étendu : une minute au moins ; Distant : 1,5 m au moins ou contact", () => {
    expect(metamagieApplicable("quickened", { ...boule, castingAction: "bonus" })).toBe(false);
    expect(metamagieApplicable("extended", boule)).toBe(false);
    expect(metamagieApplicable("extended", { ...boule, durationRounds: 10 })).toBe(true);
    expect(metamagieApplicable("distant", { ...boule, rangeM: 0, touch: false })).toBe(false);
    expect(metamagieApplicable("distant", { ...boule, rangeM: 0, touch: true })).toBe(true);
  });
  it("Subtil : une composante verbale ou somatique ; Jumelé : un sort qui gagne une cible par niveau", () => {
    expect(metamagieApplicable("subtle", { ...boule, components: ["M"] })).toBe(false);
    expect(metamagieApplicable("twinned", boule)).toBe(false);
    expect(metamagieApplicable("twinned", { ...boule, upcastAddsTarget: true })).toBe(true);
  });
});

describe("metamagiesMax et coutDesMetamagies", () => {
  it("une option par sort ; deux sous la Sorcellerie innée avec la Sorcellerie incarnée", () => {
    expect(metamagiesMax({ innee: false, incarnee: true })).toBe(1);
    expect(metamagiesMax({ innee: true, incarnee: false })).toBe(1);
    expect(metamagiesMax({ innee: true, incarnee: true })).toBe(2);
  });
  it("additionne les coûts ; l'Apothéose arcanique offre la plus chère, une fois par tour, sous la Sorcellerie innée", () => {
    expect(coutDesMetamagies(["quickened", "careful"], { apotheoseDisponible: false })).toEqual({ points: 3, gratuite: null });
    expect(coutDesMetamagies(["quickened", "careful"], { apotheoseDisponible: true })).toEqual({ points: 1, gratuite: "quickened" });
  });
});

describe("Source de magie", () => {
  it("un emplacement rend autant de points que son niveau", () => {
    expect(pointsDUnEmplacement(3)).toBe(3);
  });
  it("créer un emplacement : coût et niveau minimum de la table, niveau 5 au plus", () => {
    expect(creationEmplacement({ niveau: 1, niveauEnsorceleur: 2, points: 2 })).toEqual({ ok: true, cout: 2 });
    expect(creationEmplacement({ niveau: 3, niveauEnsorceleur: 5, points: 5 })).toEqual({ ok: true, cout: 5 });
    expect(creationEmplacement({ niveau: 3, niveauEnsorceleur: 4, points: 9 })).toEqual({ ok: false, raison: "niveau_insuffisant" });
    expect(creationEmplacement({ niveau: 2, niveauEnsorceleur: 9, points: 2 })).toEqual({ ok: false, raison: "points_insuffisants" });
    expect(creationEmplacement({ niveau: 6, niveauEnsorceleur: 20, points: 20 })).toEqual({ ok: false, raison: "niveau_trop_haut" });
  });
  it("lit la conversion et la création dans la phrase", () => {
    expect(conversionDemandee("je convertis un emplacement de niveau 2 en points de sorcellerie")).toBe(2);
    expect(conversionDemandee("je lance un sort")).toBeNull();
    expect(creationDemandee("je crée un emplacement du niveau 3")).toBe(3);
    expect(creationDemandee("je transforme mes points en un emplacement de niveau 1")).toBe(1);
  });
});

describe("Restauration ensorcelée", () => {
  it("rend la moitié du niveau d'ensorceleur, sans dépasser ce qui a été dépensé", () => {
    expect(restaurationEnsorcelee({ niveau: 5, depenses: 4 })).toBe(2);
    expect(restaurationEnsorcelee({ niveau: 9, depenses: 1 })).toBe(1);
  });
});

describe("Sort renforcé", () => {
  it("relance les dés les plus faibles, au plus le modificateur de Charisme (1 au moins)", () => {
    expect(relancesRenforcees([{ value: 1, faces: 6 }, { value: 6, faces: 6 }, { value: 2, faces: 6 }], 2)).toEqual([0, 2]);
    expect(relancesRenforcees([{ value: 5, faces: 6 }], 0)).toEqual([]);
    expect(relancesRenforcees([{ value: 2, faces: 6 }], -1)).toEqual([0]);
  });
});

describe("Sort transmuté", () => {
  it("lit le type visé parmi acide, froid, feu, foudre, poison, tonnerre", () => {
    expect(typeTransmuteDansLaPhrase("boule de feu transmutée en froid")).toBe("cold");
    expect(typeTransmuteDansLaPhrase("transmutée en tonnerre")).toBe("thunder");
    expect(typeTransmuteDansLaPhrase("transmuté")).toBeNull();
  });
});

describe("Sort ciblé dans la phrase", () => {
  it("lit l'adjectif « ciblé », jamais le nom « cible »", () => {
    expect(metamagiesDansLaPhrase("boule de feu sur la cible")).toEqual([]);
    expect(metamagiesDansLaPhrase("un trait de feu ciblé sur l'ogre")).toEqual(["seeking"]);
  });
});
