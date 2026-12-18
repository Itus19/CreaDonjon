import { describe, expect, it } from "vitest";
import type { InventoryItem } from "../schemas/blocks/inventory";
import { activeEffectsForSheet, expireEffects, type ActiveDurableEffect } from "./durableEffects";
import { dissiper } from "./dissiper";
import {
  attireeEnZones,
  bouclierSansPositions,
  rayonDAttraction,
  tenirUnObjetMaudit,
  cibleAttireeParUnBouclier,
  effetDeFureur,
  fureurAuxDegats,
  apresUnReposLong,
  declencherLaMalediction,
  enEffetEnCours,
  liensALiberer,
  maledictionDeLObjet,
  maledictionDuSrd,
  poserUneMalediction,
  refusDOter,
  refusDeRompreLeLien,
  zMaledictionPosee,
} from "./maledictions";

const bouclier: InventoryItem = { id: "b1", qty: 1, ref: { kind: "rule", key: "shield-of-missile-attraction" }, equipped: true };
const armure: InventoryItem = { id: "a1", qty: 1, ref: { kind: "rule", key: "armor-of-vulnerability" }, equipped: true };
const hache: InventoryItem = { id: "h1", qty: 1, ref: { kind: "rule", key: "berserker-axe" } };
const demoniaque: InventoryItem = { id: "d1", qty: 1, ref: { kind: "rule", key: "demon-armor" } };
const rng = { nextInt: (max: number) => max - 1 };

describe("objets maudits", () => {
  it("les quatre objets maudits du SRD sont lus des données", () => {
    for (const k of ["armor-of-vulnerability", "berserker-axe", "demon-armor", "shield-of-missile-attraction"]) expect(maledictionDeLObjet(k)).not.toBeNull();
    expect(maledictionDeLObjet("weapon-1")).toBeNull();
  });

  it("s'harmoniser au bouclier déclenche la malédiction ; l'enfiler seulement, non", () => {
    expect(declencherLaMalediction(bouclier, "don", { porteur: "pj", tirage: 0 })).toBeNull();
    const r = declencherLaMalediction(bouclier, "attune", { porteur: "pj", tirage: 0 });
    expect(r?.effet.tags).toEqual(["curse"]);
    expect(r?.effet.malediction?.objet).toBe("b1");
    expect(r?.effet.bearer).toBe("pj");
    expect(r?.effet.remainingRounds).toBeNull();
    expect(r?.fait).toMatch(/malédiction/);
    // l'effet n'est pas « lié en main » : ôter le bouclier ne le fait pas tomber
    expect(r?.effet.item).toBeUndefined();
  });

  it("l'Armure démoniaque se déclenche en l'enfilant", () => {
    expect(declencherLaMalediction(demoniaque, "don", { porteur: "pj", tirage: 0 })).not.toBeNull();
    expect(declencherLaMalediction(demoniaque, "attune", { porteur: "pj", tirage: 0 })).toBeNull();
  });

  it("l'Armure de vulnérabilité tire sa variante et pose deux vulnérabilités", () => {
    const r = declencherLaMalediction(armure, "attune", { porteur: "pj", tirage: 1 });
    expect(r?.effet.modifiers.map((m) => m.target).sort()).toEqual(["vulnerable.bludgeoning", "vulnerable.slashing"]);
  });

  it("la Hache du berserker : Désavantage avec une autre arme, pas avec elle", () => {
    const r = declencherLaMalediction(hache, "attune", { porteur: "pj", tirage: 0 })!;
    const [effet] = activeEffectsForSheet([r.effet], "pj");
    expect(effet.modifiers[0].source).toBe("item:h1");
    expect(effet.modifiers[0].when).toEqual({ other_item: true });
  });

  it("rompre le lien est refusé tant que la malédiction tient, permis après Délivrance des malédictions", () => {
    const { effet } = declencherLaMalediction(bouclier, "attune", { porteur: "pj", tirage: 0 })!;
    expect(refusDeRompreLeLien("b1", [effet])?.label).toBe(effet.label);
    expect(refusDeRompreLeLien("autre", [effet])).toBeNull();
    const fin = dissiper({ tags: ["curse"], which: "all" }, [enEffetEnCours(effet)], [], rng);
    expect(fin.ended.map((e) => e.instanceId)).toEqual([effet.instanceId]);
    expect(liensALiberer([effet], fin.ended.map((e) => e.instanceId))).toEqual(["b1"]);
    expect(refusDeRompreLeLien("b1", [])).toBeNull();
  });

  it("l'Armure démoniaque ne s'ôte pas tant que la malédiction tient", () => {
    const { effet } = declencherLaMalediction(demoniaque, "don", { porteur: "pj", tirage: 0 })!;
    expect(refusDOter("d1", [effet])).not.toBeNull();
    // le bouclier, lui, s'ôte : sa malédiction reste
    const b = declencherLaMalediction(bouclier, "attune", { porteur: "pj", tirage: 0 })!;
    expect(refusDOter("b1", [b.effet])).toBeNull();
  });
});

describe("malédiction posée par le MJ sur une créature", () => {
  const posee = zMaledictionPosee.parse({
    nom: "Malédiction du tombeau profané",
    modifiers: [{ target: "save.wis", op: "disadvantage" }],
    fin: { delivrance: true, duree: { unit: "day", amount: 1 } },
  });

  it("s'applique : ses modificateurs passent sur la fiche du porteur", () => {
    const effet = poserUneMalediction(posee, { porteur: "pnj-1", source: "mj", id: "m1" });
    expect(effet.tags).toEqual(["curse"]);
    const [actif] = activeEffectsForSheet([effet], "pnj-1");
    expect(actif.modifiers[0]).toMatchObject({ target: "save.wis", op: "disadvantage" });
  });

  it("finit par sa durée", () => {
    const effet = poserUneMalediction(posee, { porteur: "pnj-1", source: "mj", id: "m1" });
    const r = expireEffects([effet], { kind: "time", minutes: 24 * 60 });
    expect(r.kept).toHaveLength(0);
    expect(expireEffects([effet], { kind: "time", minutes: 60 }).kept).toHaveLength(1);
  });

  it("finit par Délivrance des malédictions", () => {
    const effet = poserUneMalediction(posee, { porteur: "pnj-1", source: "mj", id: "m1" });
    expect(dissiper({ tags: ["curse"], which: "all" }, [enEffetEnCours(effet)], [], rng).ended).toHaveLength(1);
  });

  it("une malédiction de récit que la Délivrance ne lève pas n'a pas l'étiquette", () => {
    const recit = zMaledictionPosee.parse({ nom: "Le serment rompu", modifiers: [], conditions: ["frightened"], fin: { delivrance: false } });
    const effet = poserUneMalediction(recit, { porteur: "pj", source: "mj", id: "m2" });
    expect(effet.tags).toBeUndefined();
    expect(effet.conditions).toEqual(["frightened"]);
    expect(dissiper({ tags: ["curse"], which: "all" }, [enEffetEnCours(effet)], [], rng).ended).toHaveLength(0);
  });

  it("une sauvegarde réussie après un Repos long y met fin (Possession démoniaque)", () => {
    const possession = maledictionDuSrd("demonic-possession")!;
    const effet = poserUneMalediction(possession, { porteur: "pj", source: "lieu", id: "m3" });
    expect(apresUnReposLong(effet, 9)).toMatchObject({ fin: false, jet: { ability: "cha", dc: 15 } });
    expect(apresUnReposLong(effet, 15)).toMatchObject({ fin: true });
    const sansJet = poserUneMalediction(posee, { porteur: "pj", source: "mj", id: "m4" });
    expect(apresUnReposLong(sansJet, 20)).toBeNull();
  });

  it("refuse une malédiction sans fin possible", () => {
    expect(zMaledictionPosee.safeParse({ nom: "X", modifiers: [], fin: { delivrance: false } }).success).toBe(true);
    expect(zMaledictionPosee.safeParse({ nom: "", modifiers: [], fin: { delivrance: true } }).success).toBe(false);
  });
});

void ({} as ActiveDurableEffect);

describe("la fureur de la Hache du berserker", () => {
  const hache = { malediction: { cle: "berserker-axe", objet: "axe1" } };
  it("blessé avec la hache dans le sac : JS de Sagesse DD 15", () => {
    expect(fureurAuxDegats({ maledictions: [hache], objetsDuSac: ["axe1"], dejaEnFureur: false })).toEqual({ ability: "wis", dc: 15, nom: "Fureur du berserker" });
  });
  it("sans la hache, ou déjà en fureur : rien", () => {
    expect(fureurAuxDegats({ maledictions: [hache], objetsDuSac: [], dejaEnFureur: false })).toBeNull();
    expect(fureurAuxDegats({ maledictions: [hache], objetsDuSac: ["axe1"], dejaEnFureur: true })).toBeNull();
  });
  it("la fureur est une conduite « berserk » sans fin de temps", () => {
    const e = effetDeFureur({ porteur: "pj", nom: "Fureur du berserker", id: "x" });
    expect(e.conduct).toEqual({ order: "berserk" });
    expect(e.remainingRounds).toBeNull();
  });
});

describe("le Bouclier d'attraction des projectiles", () => {
  const bouclier = { malediction: { cle: "shield-of-missile-attraction", objet: "s1" } };
  it("un tir sur une créature à 3 m du porteur le vise à sa place", () => {
    expect(cibleAttireeParUnBouclier({ cible: { id: "allie", pos: { x: 0, y: 0 } }, tireurId: "archer", porteurs: [{ id: "pj", pos: { x: 3, y: 0 }, maledictions: [bouclier] }] })).toBe("pj");
  });
  it("trop loin, sans malédiction, ou le porteur visé lui-même : rien ne change", () => {
    expect(cibleAttireeParUnBouclier({ cible: { id: "allie", pos: { x: 0, y: 0 } }, tireurId: "archer", porteurs: [{ id: "pj", pos: { x: 4.5, y: 0 }, maledictions: [bouclier] }] })).toBeNull();
    expect(cibleAttireeParUnBouclier({ cible: { id: "allie", pos: { x: 0, y: 0 } }, tireurId: "archer", porteurs: [{ id: "pj", pos: { x: 1.5, y: 0 }, maledictions: [] }] })).toBeNull();
    expect(cibleAttireeParUnBouclier({ cible: { id: "pj", pos: { x: 0, y: 0 } }, tireurId: "archer", porteurs: [{ id: "pj", pos: { x: 0, y: 0 }, maledictions: [bouclier] }] })).toBeNull();
  });
  it("sans plan, seule une cible engagée avec le porteur est attirée", () => {
    expect(attireeEnZones({ zoneDeLaCible: "engaged", maledictions: [bouclier] })).toBe(true);
    expect(attireeEnZones({ zoneDeLaCible: "near", maledictions: [bouclier] })).toBe(false);
    expect(attireeEnZones({ zoneDeLaCible: "engaged", maledictions: [] })).toBe(false);
  });
});

describe("un monstre sans fiche qui tient un objet maudit", () => {
  it("la malédiction se pose sur sa ligne, objet `tenu:`, et la hache peut le rendre furieux", () => {
    const r = tenirUnObjetMaudit("berserker-axe", { porteur: "participant:l1", source: "mj", tirage: 0 })!;
    expect(r.effet.malediction).toEqual({ cle: "berserker-axe", objet: "tenu:berserker-axe" });
    expect(r.effet.tags).toContain("curse");
    expect(fureurAuxDegats({ maledictions: [r.effet], objetsDuSac: ["tenu:berserker-axe"], dejaEnFureur: false })?.dc).toBe(15);
  });
  it("Délivrance des malédictions ne cherche aucune ligne de sac à délier", () => {
    const r = tenirUnObjetMaudit("berserker-axe", { porteur: "participant:l1", source: "mj", tirage: 0 })!;
    expect(liensALiberer([r.effet], [r.effet.instanceId])).toEqual([]);
  });
  it("une clé inconnue ne pose rien", () => {
    expect(tenirUnObjetMaudit("nope", { porteur: "p", source: "mj", tirage: 0 })).toBeNull();
  });
});

describe("le Bouclier à la table sans positions", () => {
  it("le rayon se lit sur la malédiction, et la phrase dit au MJ quoi rejouer", () => {
    expect(rayonDAttraction([{ malediction: { cle: "shield-of-missile-attraction", objet: "s1" } }])).toBe(3);
    expect(rayonDAttraction([{ malediction: { cle: "berserker-axe", objet: "h1" } }])).toBeNull();
    expect(bouclierSansPositions("Aria", "le gobelin", 3)).toBe("Le bouclier maudit que porte Aria attire les tirs : si Aria est à 3 m de la cible (le gobelin), rejouez ce tir contre Aria.");
  });
});
