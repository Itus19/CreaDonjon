import { describe, expect, it } from "vitest";
import {
  METAMAGIES,
  optionQuiRemplaceLEmplacement,
  sorcellerieAuLieuDEmplacement,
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
  incarneePermise,
  metamagiesConnues,
  validerMetamagie,
  rngEnregistreur,
  rngRejoue,
  faitsDuSort,
  avecDesavantage,
  protegesPrudent,
  convertirEmplacement,
  creerEmplacement,
  creationDemandee,
  sansConcentrationDemandee,
  sansConcentrationPermise,
  illusionAuLieuDEmplacement,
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
    expect(conversionDemandee("je convertis un emplacement en points")).toBe(0);
    expect(creationDemandee("je crée un emplacement de sort")).toBe(0);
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

describe("incarneePermise", () => {
  it("seulement quand les deux usages de la Sorcellerie innée sont dépensés", () => {
    expect(incarneePermise({ usagesInnee: 1, maxInnee: 2 })).toBe(false);
    expect(incarneePermise({ usagesInnee: 2, maxInnee: 2 })).toBe(true);
  });
});

describe("metamagiesConnues et validerMetamagie", () => {
  const choix = { "sorcerer-metamagic.options": ["quickened", "careful"], "sorcerer-metamagic.options-10": ["empowered", "nimp"], autre: ["subtle"] };
  it("lit les options choisies aux niveaux 2, 10 et 17, sans valeur inconnue", () => {
    expect(metamagiesConnues(choix)).toEqual(["careful", "empowered", "quickened"]);
  });
  const base = { connues: ["careful", "empowered", "quickened"] as const, faits: boule, innee: false, incarnee: false, points: 5, apotheoseDisponible: false };
  it("accepte une option connue et applicable, et dit son coût", () => {
    expect(validerMetamagie({ ...base, demandees: ["careful"] })).toEqual({ ok: true, ids: ["careful"], points: 1, gratuite: null });
  });
  it("refuse une option inconnue, inapplicable, une de trop, ou faute de points", () => {
    expect(validerMetamagie({ ...base, demandees: ["subtle"] })).toEqual({ ok: false, raison: "inconnue", id: "subtle" });
    expect(validerMetamagie({ ...base, connues: ["seeking"], demandees: ["seeking"] })).toEqual({ ok: false, raison: "inapplicable", id: "seeking" });
    expect(validerMetamagie({ ...base, demandees: ["careful", "quickened"] })).toEqual({ ok: false, raison: "trop" });
    expect(validerMetamagie({ ...base, points: 1, demandees: ["quickened"] })).toEqual({ ok: false, raison: "points" });
  });
  it("deux options sous la Sorcellerie incarnée ; l'Apothéose offre la plus chère", () => {
    expect(validerMetamagie({ ...base, innee: true, incarnee: true, apotheoseDisponible: true, points: 1, demandees: ["careful", "quickened"] })).toEqual({ ok: true, ids: ["careful", "quickened"], points: 1, gratuite: "quickened" });
  });
  it("sans option demandée : rien à payer", () => {
    expect(validerMetamagie({ ...base, demandees: [] })).toEqual({ ok: true, ids: [], points: 0, gratuite: null });
  });
});

describe("le rejeu des dés (Sort renforcé)", () => {
  it("rejoue les mêmes dés, sauf ceux à relancer", () => {
    const suite = [0, 5, 1];
    let i = 0;
    const source = { nextInt: () => suite[i++]! };
    const enr = rngEnregistreur(source);
    expect([enr.nextInt(6), enr.nextInt(6), enr.nextInt(6)]).toEqual([0, 5, 1]);
    expect(enr.des).toEqual([{ value: 1, faces: 6 }, { value: 6, faces: 6 }, { value: 2, faces: 6 }]);
    const neuf = { nextInt: () => 3 };
    const rejoue = rngRejoue(enr.des, new Set([0, 2]), neuf);
    expect([rejoue.nextInt(6), rejoue.nextInt(6), rejoue.nextInt(6)]).toEqual([3, 5, 3]);
  });
});

describe("faitsDuSort", () => {
  it("lit la fiche du sort et son résumé d'effets", () => {
    const f = faitsDuSort({
      spellKey: "hold-person",
      casting: { casting_time: { unit: "action", amount: 1 }, range: { kind: "distance", value: 18 }, duration: { unit: "minute", amount: 1 }, components: ["V", "S", "M"] },
      summary: { genre: "save", formula: null, damageType: undefined, damageTypeChoices: null },
    });
    expect(f).toEqual({ genre: "save", rangeM: 18, touch: false, damage: false, damageTypes: [], durationRounds: 10, castingAction: "action", components: ["V", "S", "M"], upcastAddsTarget: true });
  });
  it("une action Bonus, le contact, des dégâts au choix", () => {
    const f = faitsDuSort({
      spellKey: "x",
      casting: { casting_time: { unit: "bonus_action", amount: 1 }, range: { kind: "touch" }, duration: { unit: "instantaneous" }, components: ["S"] },
      summary: { genre: "attack", formula: { op: "num", value: 1 }, damageType: "fire", damageTypeChoices: ["cold", "fire"] },
    });
    expect(f).toMatchObject({ castingAction: "bonus", touch: true, rangeM: 0, damage: true, damageTypes: ["fire", "cold"], durationRounds: null });
  });
});

describe("Sort intensifié et Sort prudent", () => {
  it("le désavantage annule l'avantage, s'ajoute sinon, et ne sauve pas d'un échec d'office", () => {
    expect(avecDesavantage(null)).toBe("disadvantage");
    expect(avecDesavantage("advantage")).toBe("normal");
    expect(avecDesavantage("fail")).toBe("fail");
  });
  it("protège au plus le modificateur de Charisme, 1 au moins", () => {
    expect(protegesPrudent(["a", "b", "c", "a"], 2)).toEqual(["a", "b"]);
    expect(protegesPrudent(["a", "b"], 0)).toEqual(["a"]);
  });
});

describe("Source de magie : l'état de jeu après la conversion et la création", () => {
  it("convertir : l'emplacement est dépensé, les points reviennent sans dépasser le maximum", () => {
    expect(convertirEmplacement({ niveau: 2, emplacementsUtilises: 0, emplacementsMax: 3, pointsUtilises: 3, pointsMax: 5 })).toEqual({ ok: true, emplacementsUtilises: 1, pointsUtilises: 1, gagnes: 2 });
    expect(convertirEmplacement({ niveau: 3, emplacementsUtilises: 0, emplacementsMax: 2, pointsUtilises: 1, pointsMax: 5 })).toEqual({ ok: true, emplacementsUtilises: 1, pointsUtilises: 0, gagnes: 1 });
    expect(convertirEmplacement({ niveau: 1, emplacementsUtilises: 4, emplacementsMax: 4, pointsUtilises: 2, pointsMax: 5 })).toEqual({ ok: false, raison: "aucun_emplacement" });
    expect(convertirEmplacement({ niveau: 1, emplacementsUtilises: 0, emplacementsMax: 4, pointsUtilises: 0, pointsMax: 5 })).toEqual({ ok: false, raison: "points_au_maximum" });
  });
  it("créer : un emplacement de plus (le compte des dépensés baisse, sous zéro s'il le faut), les points dépensés", () => {
    expect(creerEmplacement({ niveau: 1, niveauEnsorceleur: 3, emplacementsUtilises: 0, pointsUtilises: 0, pointsMax: 3 })).toEqual({ ok: true, emplacementsUtilises: -1, pointsUtilises: 2, cout: 2 });
    expect(creerEmplacement({ niveau: 2, niveauEnsorceleur: 3, emplacementsUtilises: 2, pointsUtilises: 1, pointsMax: 3 })).toEqual({ ok: false, raison: "points_insuffisants" });
  });
});

describe("Compagnon draconique : sans Concentration", () => {
  it("seulement Convocation de dragon, avec l'aptitude", () => {
    expect(sansConcentrationPermise({ spellKey: "summon-dragon", aptitudes: ["draconic-sorcery-dragon-companion"] })).toBe(true);
    expect(sansConcentrationPermise({ spellKey: "summon-dragon", aptitudes: [] })).toBe(false);
    expect(sansConcentrationPermise({ spellKey: "fireball", aptitudes: ["draconic-sorcery-dragon-companion"] })).toBe(false);
    // V4-197 (Asservissement) : une aptitude qui nomme le sort par son modificateur.
    expect(sansConcentrationPermise({ spellKey: "convocation-d-exemple", aptitudes: [], modifiers: [{ target: "spell_no_concentration.convocation-d-exemple", value: 1 }] })).toBe(true);
    expect(sansConcentrationPermise({ spellKey: "fireball", aptitudes: [], modifiers: [{ target: "spell_no_concentration.convocation-d-exemple", value: 1 }] })).toBe(false);
  });
  it("la phrase le demande", () => {
    expect(sansConcentrationDemandee("je convoque un dragon sans concentration")).toBe(true);
    expect(sansConcentrationDemandee("je convoque un dragon sans me concentrer")).toBe(true);
    expect(sansConcentrationDemandee("je convoque un dragon")).toBe(false);
  });
});

describe("V4-197 — Sorcellerie psionique : le sort payé par les points", () => {
  const aptitudes = [{ key: "psi", activation: { activations: [{ cast_options: [{ id: "psi", only_spells: ["mind-spike"], replaces_slot: true as const, no_components: true as const, cost: { resources: [{ key: "sorcery-points" }] } }] }] } }];
  it("lit la phrase qui paie par les points", () => {
    expect(sorcellerieAuLieuDEmplacement("Je lance piqûre mentale avec mes points de sorcellerie")).toBe(true);
    expect(sorcellerieAuLieuDEmplacement("Je lance piqûre mentale par la sorcellerie")).toBe(true);
    expect(sorcellerieAuLieuDEmplacement("Je lance piqûre mentale")).toBe(false);
  });
  it("trouve l'option pour un sort permis seulement", () => {
    expect(optionQuiRemplaceLEmplacement(aptitudes, "mind-spike")).toEqual({ ruleKey: "psi", optionId: "psi", ressource: "sorcery-points", sansComposantes: true });
    expect(optionQuiRemplaceLEmplacement(aptitudes, "fireball")).toBeNull();
  });
});

describe("V4-197 — Créatures fantasmagoriques : la version Illusion dans la phrase", () => {
  it("reconnaît « en illusion », « fantasmagorique », « spectrale »", () => {
    expect(illusionAuLieuDEmplacement("je lance convocation de bête en illusion")).toBe(true);
    expect(illusionAuLieuDEmplacement("une fée fantasmagorique")).toBe(true);
    expect(illusionAuLieuDEmplacement("une bête spectrale")).toBe(true);
    expect(illusionAuLieuDEmplacement("je lance convocation de bête")).toBe(false);
  });
  it("l'option rend son prix et la moitié des PV", () => {
    const features = [{ key: "illusionniste-creatures-fantasmagoriques", activation: { activations: [{ cast_options: [{ id: "illusion", only_spells: ["convocation-de-bete"], replaces_slot: true as const, summon_hp: "half" as const, cost: { resources: [{ key: "creatures-fantasmagoriques", amount: { op: "num" as const, value: 1 } }] } }] }] } }];
    expect(optionQuiRemplaceLEmplacement(features, "convocation-de-bete")).toMatchObject({ ressource: "creatures-fantasmagoriques", moitieDesPv: true, montant: { op: "num", value: 1 } });
    expect(optionQuiRemplaceLEmplacement(features, "convocation-de-fee")).toBeNull();
  });
});
