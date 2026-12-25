import { describe, expect, it } from "vitest";
import { actionCommuneDemandee, beteDuPartage, chargeDemandee, chargeDuTexte, renverseeParLaCharge, appelDuCompagnon, chiffrerLeTexte, compagnonQuiSuit, ficheDuCompagnon, forceDemandee, motsDuNom, paiementDeLOrdre, paiementDemande, pvAuCombat, pvGardesDuCompagnon, rappelDuCompagnon, restaurable } from "./compagnonPrimitif";
import type { StatBlockBlockData } from "../schemas/rule-blocks";

// Des fiches inventées : aucune donnée de règles réelle (le contenu du manuel n'entre jamais dans Git).
const FICHES = [
  { cle: "bete-des-nuees", mots: motsDuNom("Bête des nuées"), variantes: [] },
  { cle: "bete-des-roches", mots: motsDuNom("Bête des roches"), variantes: [{ id: "ecrasante", mots: motsDuNom("Écrasante") }, { id: "tranchante", mots: motsDuNom("Tranchante") }] },
];

describe("V4-197 — le compagnon primitif", () => {
  it("lit l'appel : la fiche nommée, sinon la première ; la variante nommée, sinon la première", () => {
    expect(appelDuCompagnon("J'appelle ma bête des roches, aux griffes tranchantes", FICHES)).toEqual({ cle: "bete-des-roches", variante: "tranchante", nomme: true });
    expect(appelDuCompagnon("Je convoque mon compagnon", FICHES)).toEqual({ cle: "bete-des-nuees", variante: null, nomme: false });
    expect(appelDuCompagnon("J'invoque la bête des roches", FICHES)).toEqual({ cle: "bete-des-roches", variante: "ecrasante", nomme: true });
    expect(appelDuCompagnon("J'appelle le garde", FICHES)).toBeNull();
    expect(appelDuCompagnon("Je caresse ma bête", FICHES)).toBeNull();
    expect(appelDuCompagnon("J'appelle ma bête", [])).toBeNull();
  });

  it("lit le rappel à la vie, et la borne d'une heure", () => {
    expect(rappelDuCompagnon("Je ramène ma bête à la vie")).toBe(true);
    expect(rappelDuCompagnon("Je ranime mon compagnon")).toBe(true);
    expect(rappelDuCompagnon("Je ramène le garde")).toBe(false);
    expect(restaurable({ mortA: 100 }, 160)).toBe(true);
    expect(restaurable({ mortA: 100 }, 161)).toBe(false);
    expect(restaurable({}, 100)).toBe(false);
  });

  it("fait payer l'ordre : l'attaque cédée pour la frappe pendant l'action Attaque, l'action Bonus sinon", () => {
    expect(paiementDeLOrdre({ demande: null, frappe: true, attaqueLibre: true, bonusLibre: true })).toEqual({ ok: true, paiement: "attaque" });
    expect(paiementDeLOrdre({ demande: null, frappe: true, attaqueLibre: false, bonusLibre: true })).toEqual({ ok: true, paiement: "bonus" });
    expect(paiementDeLOrdre({ demande: null, frappe: false, attaqueLibre: true, bonusLibre: true })).toEqual({ ok: true, paiement: "bonus" });
    expect(paiementDeLOrdre({ demande: "bonus", frappe: true, attaqueLibre: true, bonusLibre: false })).toEqual({ ok: false, raison: "sans_bonus" });
    expect(paiementDeLOrdre({ demande: "attaque", frappe: false, attaqueLibre: true, bonusLibre: true })).toEqual({ ok: false, raison: "frappe_seule" });
    expect(paiementDeLOrdre({ demande: null, frappe: true, attaqueLibre: false, bonusLibre: false })).toEqual({ ok: false, raison: "sans_bonus" });
    expect(paiementDemande("Ma bête mord le garde, en action bonus")).toBe("bonus");
    expect(paiementDemande("À la place d'une attaque, ma bête mord le garde")).toBe("attaque");
    expect(paiementDemande("Ma bête mord le garde")).toBeNull();
  });

  it("lit l'action commune en plus et la frappe de force", () => {
    expect(actionCommuneDemandee("Ma bête mord le garde puis se désengage")).toBe("disengage");
    expect(actionCommuneDemandee("Ma bête mord le garde et esquive")).toBe("dodge");
    expect(actionCommuneDemandee("Ma bête mord le garde")).toBeNull();
    expect(forceDemandee("Ma bête frappe le garde de force")).toBe(true);
    expect(forceDemandee("Ma bête frappe le garde")).toBe(false);
  });

  it("chiffre le texte de la fiche avec les nombres du maître", () => {
    const refs = { spell_attack_bonus: 5, spell_save_dc: 13, "ability.wis": 3, proficiency: 2 };
    expect(chiffrerLeTexte("Corps à corps : bonus égal à votre modificateur d'attaque des sorts. Touché : 1d6 + 2 + votre modificateur de Sagesse dégâts, et la cible subit l'état Agrippé (évasion DD égal à votre DD de sauvegarde des sorts).", refs)).toBe(
      "Corps à corps : +5. Touché : 1d6 + 2 + 3 dégâts, et la cible subit l'état Agrippé (évasion DD 13).",
    );
    expect(chiffrerLeTexte("Ajoutez votre bonus de maîtrise.", refs)).toBe("Ajoutez 2.");
    expect(chiffrerLeTexte("votre modificateur de Force", refs)).toBe("votre modificateur de Force");
  });

  it("donne à la fiche les nombres du profil, et le bonus de maîtrise à chaque sauvegarde avec le lien", () => {
    const stat = { size: "M", creature_type: "Bête", armor_class: 10, hit_points: 1, hit_dice: "1d8", speed: {}, abilities: { str: 14, dex: 12, con: 15, int: 8, wis: 14, cha: 11 }, challenge_rating: 0, proficiency_bonus: 2 } as unknown as StatBlockBlockData;
    const profil = { armor_class: 16, hit_points: 20, proficiency_bonus: 3, attack_bonus: 6, save_dc: 14, multiattack_count: null };
    const fiche = ficheDuCompagnon(stat, profil, true);
    expect([fiche.armor_class, fiche.hit_points, fiche.proficiency_bonus]).toEqual([16, 20, 3]);
    expect(fiche.saving_throws).toEqual([
      { ability: "str", bonus: 5 },
      { ability: "dex", bonus: 4 },
      { ability: "con", bonus: 5 },
      { ability: "int", bonus: 2 },
      { ability: "wis", bonus: 5 },
      { ability: "cha", bonus: 3 },
    ]);
    // Et à chaque test : Athlétisme Force + 3, Perception gardée si la fiche la donne plus forte.
    const avecPerception = ficheDuCompagnon({ ...stat, skills: [{ name: "Perception", bonus: 9 }] }, profil, true);
    expect(avecPerception.skills?.find((x) => x.name === "athletics")?.bonus).toBe(5);
    expect(avecPerception.skills?.find((x) => x.name === "perception")?.bonus).toBe(9);
    expect(avecPerception.skills).toHaveLength(18);
    expect(ficheDuCompagnon(stat, profil, false).saving_throws).toBeUndefined();
    expect(ficheDuCompagnon(stat, profil, false).skills).toBeUndefined();
  });

  it("suit son maître vivant, et entre au combat avec les PV qu'il garde", () => {
    expect(compagnonQuiSuit({ pj: { entityId: "b", cle: "x", pv: 4 } }, "pj")).toBe("b");
    expect(compagnonQuiSuit({ pj: { entityId: "b", cle: "x", pv: 0, mortA: 5 } }, "pj")).toBeNull();
    expect(compagnonQuiSuit(undefined, "pj")).toBeNull();
    expect(pvAuCombat({ pv: null }, 20)).toBe(20);
    expect(pvAuCombat({ pv: 7 }, 20)).toBe(7);
    expect(pvAuCombat({ pv: 30 }, 20)).toBe(20);
  });
  it("à la table, la bête revient avec ses PV gardés, jamais au-delà du maximum recalculé", () => {
    expect(pvGardesDuCompagnon(7, 20)).toBe(7);
    expect(pvGardesDuCompagnon(30, 20)).toBe(20);
    expect(pvGardesDuCompagnon(null, 20)).toBe(20);
    expect(pvGardesDuCompagnon(undefined, null)).toBeNull();
  });
  it("à la table, le sort lancé sur soi touche aussi la bête debout à portée", () => {
    const ligne = (id: string, o: Partial<{ entity_id: string; rule_key: string; summoned_by: string; hp_current: number; pos_x: number; pos_y: number }>) => ({ id, entity_id: null, rule_key: null, summoned_by: null, hp_current: 10, pos_x: null, pos_y: null, ...o });
    const lignes = [ligne("m", { entity_id: "pj", pos_x: 0, pos_y: 0 }), ligne("b", { rule_key: "bete", summoned_by: "m", pos_x: 6, pos_y: 0 })];
    expect(beteDuPartage(lignes, { maitreEntityId: "pj", creatures: ["bete"], metres: 30 })).toBe("b");
    expect(beteDuPartage(lignes, { maitreEntityId: "pj", creatures: ["bete"], metres: 3 })).toBeNull();
    expect(beteDuPartage(lignes, { maitreEntityId: "pj", creatures: ["autre"], metres: 30 })).toBeNull();
    expect(beteDuPartage([lignes[0]!, { ...lignes[1]!, hp_current: 0 }], { maitreEntityId: "pj", creatures: ["bete"], metres: 30 })).toBeNull();
  });
  it("lit le coup à élan : le pas en ligne droite, les dés en plus, la taille qu'il renverse", () => {
    const charge = chargeDuTexte("Touché : 1d8 + 5 dégâts. Si la bête s'est déplacée d'au moins 6 m en ligne droite vers la cible avant de toucher, la cible subit 1d6 dégâts supplémentaires du même type, ainsi que l'état À terre s'il s'agit d'une créature de taille G ou inférieure.");
    expect(charge).toEqual({ minM: 6, des: { count: 1, faces: 6 }, renverseJusqua: "large" });
    expect(renverseeParLaCharge(charge!, "large")).toBe(true);
    expect(renverseeParLaCharge(charge!, "huge")).toBe(false);
    expect(renverseeParLaCharge(charge!, null)).toBe(true);
    expect(chargeDuTexte("Touché : 1d8 + 5 dégâts.")).toBeNull();
    expect(chargeDemandee("Ma bête charge le garde")).toBe(true);
    expect(chargeDemandee("Ma bête fonce sur le garde")).toBe(true);
    expect(chargeDemandee("Ma bête mord le garde")).toBe(false);
  });
});
