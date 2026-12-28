import { describe, expect, it } from "vitest";
import {
  bonusEcrit,
  conditionsDuJour,
  lireFabrication,
  trouverParLeNom,
  coutDuDepart,
  joursAvecAides,
  jourDeTravail,
  lireRarete,
  livrerLOuvrage,
  matieresDisponibles,
  nouvelOuvrage,
  outilHorsListe,
  planDOuvrage,
  poserLOuvrage,
  retenirLEssai,
  type FicheDObjet,
  type PersoArtisan,
  type PlanDOuvrage,
} from "./fabrication";
import { FABRICATION_SRD, lireTablesDeFabrication } from "./fabricationSrd";
import donnees from "../../../data/srd/fabrication-2024.json";
import type { InventoryBlockData } from "../schemas/blocks/inventory";
import { zInventoryBlockData } from "../schemas/blocks/inventory";

const PO = 100;

function objet(cle: string, nom: string, po: number, artisanat: string[], extra: Partial<FicheDObjet> = {}): FicheDObjet {
  return { genre: "objet", cle, nom, prixCp: po * PO, artisanat, categorie: "autre", ...extra };
}

function plan(f: Parameters<typeof planDOuvrage>[0]): PlanDOuvrage {
  const r = planDOuvrage(f);
  if (!r.ok) throw new Error(r.raison);
  return r.plan;
}

const forgeron: PersoArtisan = {
  nom: "Ysolde",
  outilsMaitrises: ["smiths-tools", "woodcarvers-tools", "herbalism-kit"],
  competences: [],
  outilsPossedes: ["smiths-tools", "woodcarvers-tools", "herbalism-kit"],
  sortPrepare: () => false,
  objets: [],
};

const SAC: InventoryBlockData = { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } };

describe("les données de la fabrication", () => {
  it("se lisent et se valident au chargement", () => {
    expect(FABRICATION_SRD.minutesParJour).toBe(480);
    expect(FABRICATION_SRD.parchemin.parNiveau[3]).toEqual({ jours: 5, cp: 150 * PO });
    expect(FABRICATION_SRD.magique.parRarete.rare).toEqual({ jours: 50, cp: 2_000 * PO, valeurCp: 4_000 * PO });
  });
  it("refusent une table incomplète", () => {
    const casse = { ...donnees, parchemin: { ...donnees.parchemin, table: donnees.parchemin.table.slice(1) } };
    expect(() => lireTablesDeFabrication(casse)).toThrow();
  });
});

describe("un objet ordinaire", () => {
  it("une arbalète lourde (50 po) : 25 po de matières et 5 jours", () => {
    const p = plan(objet("heavy-crossbow", "Arbalète lourde", 50, ["woodcarvers-tools"]));
    expect(p.matieresCp).toBe(25 * PO);
    expect(p.jours).toBe(5);
    expect(p.outils).toEqual(["woodcarvers-tools"]);
  });
  it("un harnois (1 500 po) : 750 po et 150 jours ; avec une aide, 75 jours", () => {
    const p = plan(objet("plate-armor", "Harnois", 1500, ["smiths-tools"]));
    expect(p.matieresCp).toBe(750 * PO);
    expect(p.jours).toBe(150);
    expect(joursAvecAides(p.jours, 2)).toBe(75);
  });
  it("arrondit les matières à l'inférieur et les jours au supérieur", () => {
    const p = planDOuvrage({ genre: "objet", cle: "x", nom: "X", prixCp: 1501, artisanat: ["smiths-tools"], categorie: "autre" });
    expect(p.ok && p.plan.matieresCp).toBe(750);
    expect(p.ok && p.plan.jours).toBe(2);
    expect(joursAvecAides(5, 2)).toBe(3);
  });
  it("hors de toute liste, l'outil vient de la table fermée", () => {
    expect(outilHorsListe("rapier", "weapon_melee")).toBe("smiths-tools");
    expect(outilHorsListe("inconnu", "weapon_ranged")).toBe("woodcarvers-tools");
    const p = plan(objet("rapier", "Rapière", 25, [], { categorie: "weapon_melee" }));
    expect(p.outils).toEqual(["smiths-tools"]);
  });
  it("un lot (20 flèches) se fabrique en entier", () => {
    expect(plan(objet("arrows", "Flèches", 1, ["woodcarvers-tools"], { lot: 20 })).quantite).toBe(20);
  });
  it("une monture ne se fabrique pas ; un objet sans prix non plus", () => {
    expect(planDOuvrage(objet("warhorse", "Cheval de guerre", 400, []))).toEqual({ ok: false, raison: "Cheval de guerre ne se fabrique pas." });
    expect(planDOuvrage({ genre: "objet", cle: "z", nom: "Z", prixCp: null, artisanat: [], categorie: "autre" }).ok).toBe(false);
  });
});

describe("les conditions du jour", () => {
  const harnois = plan(objet("plate-armor", "Harnois", 1500, ["smiths-tools"]));
  it("sans l'outil, refus avec la raison en mots", () => {
    const r = conditionsDuJour({ plan: harnois, perso: { ...forgeron, outilsPossedes: [] } });
    expect(r).toEqual({ ok: false, raisons: ["il te faut des outils de forgeron, sous la main"] });
  });
  it("sans la maîtrise, refus avec la raison en mots", () => {
    const r = conditionsDuJour({ plan: harnois, perso: { ...forgeron, outilsMaitrises: [] } });
    expect(r).toEqual({ ok: false, raisons: ["il te manque la maîtrise des outils de forgeron"] });
  });
  it("une aide sans la maîtrise ne compte pas ; une seule aide en temps normal", () => {
    const r = conditionsDuJour({
      plan: harnois,
      perso: forgeron,
      aides: [
        { nom: "Bran", outilsMaitrises: [], competences: [] },
        { nom: "Odo", outilsMaitrises: ["smiths-tools"], competences: [] },
        { nom: "Mira", outilsMaitrises: ["smiths-tools"], competences: [] },
      ],
    });
    expect(r.ok && r.aides).toEqual(["Odo"]);
    expect(r.ok && r.aidesRefusees).toEqual([
      { nom: "Bran", raison: "il lui manque la maîtrise des outils de forgeron" },
      { nom: "Mira", raison: "une seule personne peut t'aider" },
    ]);
  });
  it("le MJ peut changer l'outil et permettre plus d'aides", () => {
    const r = conditionsDuJour({ plan: harnois, perso: forgeron, outilImpose: "woodcarvers-tools", maxAides: 2, aides: [{ nom: "Odo", outilsMaitrises: ["woodcarvers-tools"], competences: [] }, { nom: "Mira", outilsMaitrises: ["woodcarvers-tools"], competences: [] }] });
    expect(r.ok && r.outil).toBe("woodcarvers-tools");
    expect(r.ok && r.aides).toEqual(["Odo", "Mira"]);
  });
});

describe("une potion de guérison", () => {
  it("matériel d'herboriste, 25 po, 1 jour", () => {
    const p = plan({ genre: "magique", cle: "potion-of-healing", nom: "Potion de guérison", rarete: "Common", categorie: "Potions", consommable: true, sorts: [], recoit: null, base: null });
    expect(p.genre).toBe("potion");
    expect(p.outils).toEqual(["herbalism-kit"]);
    expect(p.matieresCp).toBe(25 * PO);
    expect(p.jours).toBe(1);
    expect(p.competence).toBeNull();
    expect(p.matieresATrouver).toBe(false);
  });
});

describe("un parchemin de sort", () => {
  const boule = plan({ genre: "parchemin", sort: { cle: "fireball", nom: "Boule de feu", niveau: 3, materiel: { text: "a ball of bat guano and sulfur", consumed: false } } });
  const mage: PersoArtisan = { nom: "Elric", outilsMaitrises: [], competences: ["arcana"], outilsPossedes: [], sortPrepare: (c) => c === "fireball", objets: [], nomDuSort: () => "Boule de feu" };
  it("niveau 3 : 150 po et 5 jours", () => {
    expect(boule.matieresCp).toBe(150 * PO);
    expect(boule.jours).toBe(5);
    expect(boule.cle).toBe("spell-scroll");
  });
  it("Arcanes OU le matériel de calligraphe ; refusé le jour où le sort n'est pas préparé", () => {
    expect(conditionsDuJour({ plan: boule, perso: mage }).ok).toBe(true);
    expect(conditionsDuJour({ plan: boule, perso: { ...mage, competences: [], outilsMaitrises: ["calligraphers-supplies"] } }).ok).toBe(true);
    expect(conditionsDuJour({ plan: boule, perso: { ...mage, competences: [] } })).toEqual({ ok: false, raisons: ["il te manque la maîtrise d'Arcanes ou du matériel de calligraphe"] });
    expect(conditionsDuJour({ plan: boule, perso: { ...mage, sortPrepare: () => false } })).toEqual({ ok: false, raisons: ["tu n'as pas préparé Boule de feu aujourd'hui"] });
  });
  const rappel = plan({ genre: "parchemin", sort: { cle: "revivify", nom: "Retour à la vie", niveau: 3, materiel: { text: "a diamond worth 300+ GP, which the spell consumes", cost_gp: 300, consumed: true } } });
  const pretre: PersoArtisan = { ...mage, sortPrepare: () => true, objets: [{ id: "d1", nom: "Diamant", qty: 1, valeurPo: 300 }] };
  it("la composante doit être sous la main, et ne part qu'à la fin", () => {
    expect(conditionsDuJour({ plan: rappel, perso: { ...pretre, objets: [] } }).ok).toBe(false);
    const c = conditionsDuJour({ plan: rappel, perso: pretre });
    expect(c.ok && c.composanteId).toBe("d1");
    let o = nouvelOuvrage({ id: "w1", plan: rappel, jour: 10 });
    let sac = poserLOuvrage({ ...SAC, items: [{ id: "d1", label: "Diamant", qty: 1 }] }, o);
    for (let j = 0; j < 4; j++) o = jourDeTravail({ ouvrage: o, plan: rappel, aides: [], jour: 10 + j }).ouvrage;
    sac = poserLOuvrage(sac, o);
    expect(sac.items.map((i) => i.id)).toEqual(["d1"]);
    const fin = jourDeTravail({ ouvrage: o, plan: rappel, aides: [], jour: 14 });
    expect(fin.fini).toBe(true);
    const livre = livrerLOuvrage({ inventaire: sac, ouvrage: fin.ouvrage, plan: rappel, nouvelId: () => "s1", parchemin: { dc: 15, attack_bonus: 7 }, composanteId: "d1" });
    expect(livre.items).toEqual([{ id: "s1", ref: { kind: "rule", key: "spell-scroll" }, qty: 1, spell: { kind: "rule", key: "revivify" }, scroll: { dc: 15, attack_bonus: 7 } }]);
    expect(livre.crafting?.works).toEqual([]);
    expect(zInventoryBlockData.safeParse(livre).success).toBe(true);
  });
});

describe("un objet magique", () => {
  const cape = { genre: "magique" as const, cle: "cloak-of-protection", nom: "Cape de protection", rarete: "Uncommon", categorie: "Wondrous Items", consommable: false, sorts: [], recoit: null, base: null };
  it("rare : 2 000 po et 50 jours ; la moitié pour un consommable", () => {
    const rare = plan({ ...cape, rarete: "Rare" });
    expect(rare.matieresCp).toBe(2000 * PO);
    expect(rare.jours).toBe(50);
    const potion = plan({ ...cape, cle: "potion-of-fire-breath", rarete: "Rare", categorie: "Potions", consommable: true });
    expect(potion.matieresCp).toBe(1000 * PO);
    expect(potion.jours).toBe(25);
    expect(potion.outils).toEqual(["alchemists-supplies", "herbalism-kit"]);
    expect(plan({ ...cape, rarete: "Common", consommable: true }).jours).toBe(3);
  });
  it("refusé sans Arcanes", () => {
    const p = plan(cape);
    const sans = { ...forgeron, outilsMaitrises: ["tinkers-tools"], outilsPossedes: ["tinkers-tools"] };
    expect(conditionsDuJour({ plan: p, perso: sans })).toEqual({ ok: false, raisons: ["il te manque la maîtrise d'Arcanes"] });
    expect(conditionsDuJour({ plan: p, perso: { ...sans, competences: ["arcana"] } }).ok).toBe(true);
  });
  it("une armure +1 demande l'armure de base : dans le sac, ou achetée en plus", () => {
    expect(planDOuvrage({ ...cape, cle: "armor-1", nom: "Armure +1", categorie: "Armor", recoit: "armor" }).ok).toBe(false);
    const harnois = objet("plate-armor", "Harnois", 1500, ["smiths-tools"]);
    const p = plan({ ...cape, cle: "armor-1", nom: "Armure +1", rarete: "Rare", categorie: "Armor", recoit: "armor", base: harnois });
    expect(p.outils).toEqual(["smiths-tools"]);
    expect(coutDuDepart(p, false)).toBe(3500 * PO);
    expect(coutDuDepart(p, true)).toBe(2000 * PO);
    const sac: InventoryBlockData = { ...SAC, items: [{ id: "h", ref: { kind: "rule", key: "plate-armor" }, qty: 1, equipped: true }] };
    const o = { ...nouvelOuvrage({ id: "w", plan: p, jour: 0, baseItemId: "h" }), progress: 49 };
    const fin = jourDeTravail({ ouvrage: o, plan: p, aides: [], jour: 60 });
    const livre = livrerLOuvrage({ inventaire: poserLOuvrage(sac, fin.ouvrage), ouvrage: fin.ouvrage, plan: p, nouvelId: () => "n" });
    expect(livre.items).toEqual([{ id: "h", ref: { kind: "rule", key: "plate-armor" }, qty: 1, equipped: true, magic: { kind: "rule", key: "armor-1" } }]);
    const achete = livrerLOuvrage({ inventaire: SAC, ouvrage: nouvelOuvrage({ id: "w", plan: p, jour: 0 }), plan: p, nouvelId: () => "n" });
    expect(achete.items).toEqual([{ id: "n", ref: { kind: "rule", key: "plate-armor" }, qty: 1, magic: { kind: "rule", key: "armor-1" } }]);
  });
  it("chaque sort que l'objet lance est préparé chaque jour", () => {
    const baguette = plan({ ...cape, cle: "wand-of-magic-missiles", nom: "Baguette de projectiles magiques", categorie: "Wand", sorts: ["magic-missile"] });
    const mage = { ...forgeron, competences: ["arcana" as const], outilsPossedes: ["woodcarvers-tools"] };
    expect(conditionsDuJour({ plan: baguette, perso: mage }).ok).toBe(false);
    expect(conditionsDuJour({ plan: baguette, perso: { ...mage, sortPrepare: () => true } }).ok).toBe(true);
  });
  it("un artefact ne se fabrique pas ; une rareté variable demande la variante", () => {
    expect(planDOuvrage({ ...cape, rarete: "Artifact" })).toEqual({ ok: false, raison: "Cape de protection est un artefact : les artefacts ne se fabriquent pas." });
    expect(planDOuvrage({ ...cape, rarete: "Uncommon (+1), Rare (+2), or Very Rare (+3)" }).ok).toBe(false);
  });
  it("lit la rareté en anglais comme en français", () => {
    expect(lireRarete("Very Rare")).toBe("very_rare");
    expect(lireRarete("très rare")).toBe("very_rare");
    expect(lireRarete("peu commun")).toBe("uncommon");
    expect(lireRarete("Légendaire")).toBe("legendary");
    expect(lireRarete("Rarity Varies")).toBe("variable");
  });
});

describe("les matières d'un objet magique", () => {
  const base = { graine: "partie-1", lieuId: "lieu-1", cle: "cloak-of-protection", essais: [] };
  it("pas de marchand hors d'une localité", () => {
    expect(matieresDisponibles({ ...base, taille: null, jour: 3 }).ok).toBe(false);
  });
  it("tirage à graine fixe : redemander le même jour rend la même réponse", () => {
    const a = matieresDisponibles({ ...base, taille: "village", jour: 3 });
    expect(matieresDisponibles({ ...base, taille: "village", jour: 3 })).toEqual(a);
  });
  it("environ 75 % en ville, 25 % ailleurs", () => {
    const ok = (taille: "ville" | "village") => Array.from({ length: 400 }, (_, j) => matieresDisponibles({ ...base, taille, jour: j }).ok).filter(Boolean).length;
    expect(ok("ville")).toBeGreaterThan(260);
    expect(ok("village")).toBeLessThan(140);
  });
  it("un essai raté se garde : pas de nouvel essai avant 7 jours", () => {
    let jour = 0;
    let r = matieresDisponibles({ ...base, taille: "village", jour });
    while (r.ok) r = matieresDisponibles({ ...base, taille: "village", jour: ++jour });
    expect(r.essai).toEqual({ key: base.cle, location_id: "lieu-1", day: jour });
    const sac = retenirLEssai(SAC, r.essai!);
    const essais = sac.crafting!.checks!;
    expect(matieresDisponibles({ ...base, essais, taille: "ville", jour: jour + 6 })).toEqual({ ok: false, raison: "les matières n'étaient pas à vendre ici ; nouvel essai dans 1 jour" });
    const apres = matieresDisponibles({ ...base, essais, taille: "ville", jour: jour + 7 });
    expect(apres.ok || apres.essai?.day === jour + 7).toBe(true);
  });
});

describe("l'ouvrage au fil des jours", () => {
  const arbalete = plan(objet("heavy-crossbow", "Arbalète lourde", 50, ["woodcarvers-tools"]));
  it("les jours n'ont pas à se suivre : l'ouvrage repris garde ses jours faits", () => {
    let o = nouvelOuvrage({ id: "w", plan: arbalete, jour: 1 });
    expect(o.materials_paid_cp).toBe(25 * PO);
    o = jourDeTravail({ ouvrage: o, plan: arbalete, aides: [], jour: 1 }).ouvrage;
    o = jourDeTravail({ ouvrage: o, plan: arbalete, aides: [], jour: 2 }).ouvrage;
    const sac = poserLOuvrage(SAC, o);
    // Un voyage de dix jours plus tard :
    const repris = sac.crafting!.works[0]!;
    const j = jourDeTravail({ ouvrage: repris, plan: arbalete, aides: [], jour: 12 });
    expect(j.ouvrage.progress).toBe(3);
    expect(j.restants).toBe(2);
    expect(j.fait).toBe("Une journée de travail sur Arbalète lourde : 2 journées de travail restent.");
  });
  it("au dernier jour, l'objet entre dans le sac et s'empile", () => {
    const o = { ...nouvelOuvrage({ id: "w", plan: arbalete, jour: 1 }), progress: 4 };
    const fin = jourDeTravail({ ouvrage: o, plan: arbalete, aides: ["Odo"], jour: 5 });
    expect(fin.fini).toBe(true);
    const sac = { ...SAC, items: [{ id: "a", ref: { kind: "rule" as const, key: "heavy-crossbow" }, qty: 1 }] };
    expect(livrerLOuvrage({ inventaire: poserLOuvrage(sac, fin.ouvrage), ouvrage: fin.ouvrage, plan: arbalete, nouvelId: () => "n" }).items).toEqual([{ id: "a", ref: { kind: "rule", key: "heavy-crossbow" }, qty: 2 }]);
  });
  it("aucun coût ni durée n'est stocké dans l'ouvrage", () => {
    const o = nouvelOuvrage({ id: "w", plan: arbalete, jour: 1 });
    expect(Object.keys(o).sort()).toEqual(["id", "key", "kind", "label", "materials_paid_cp", "progress", "started_day"]);
  });
});

describe("la phrase du solo", () => {
  it("lit l'intention de fabriquer", () => {
    expect(lireFabrication("Je forge une épée longue")).toEqual({ kind: "nouveau", jours: null });
    expect(lireFabrication("je prépare une potion de guérison")).toEqual({ kind: "nouveau", jours: null });
    expect(lireFabrication("Je recopie Projectile magique sur un parchemin")).toEqual({ kind: "parchemin", jours: null });
    expect(lireFabrication("je continue mon armure pendant trois jours")).toEqual({ kind: "continuer", jours: 3 });
    expect(lireFabrication("je reprends mon ouvrage jusqu'au bout")).toEqual({ kind: "continuer", jours: Infinity });
    expect(lireFabrication("je forge pendant 5 jours")).toEqual({ kind: "nouveau", jours: 5 });
  });
  it("laisse passer ce qui ne parle pas de fabriquer", () => {
    expect(lireFabrication("je regarde le forgeron travailler")).toBeNull();
    expect(lireFabrication("je prépare mon sac")).toBeNull();
  });
  it("trouve l'objet par son nom, le plus long l'emporte", () => {
    const c = [{ cle: "crossbow-light", noms: ["Arbalète légère"] }, { cle: "crossbow-heavy", noms: ["Arbalète lourde", "Heavy Crossbow"] }, { cle: "bolts", noms: ["Carreaux"] }];
    expect(trouverParLeNom("je fabrique une arbalète lourde", c)?.cle).toBe("crossbow-heavy");
    expect(trouverParLeNom("je fabrique une épée", c)).toBeNull();
    expect(bonusEcrit("une épée longue +1")).toBe(1);
    expect(bonusEcrit("une épée longue")).toBeNull();
  });
});
