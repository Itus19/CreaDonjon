import type { Ability } from "./abilities";
import { proprieteDeCaracteristique } from "./crosseDesDruides";
import { PROPRIETE_MAINS_NUES } from "./moine";
import type { WeaponData } from "./srdMapping";

/**
 * V4-195 — Modification d'apparence, option Armes naturelles (SRD 5.2.1), en
 * fonction PURE. Le sort pose sur son lanceur un effet qui dure dont le
 * modificateur `natural_weapon.<type>` porte les faces du dé (6) ; la fiche le
 * lit (`armeNaturelle`). La frappe à mains nues devient alors une arme : 1d6 du
 * type de l'arme poussée (griffes : tranchants ; crocs, cornes : perforants ;
 * sabots : contondants), par la caractéristique d'incantation quand elle vaut
 * mieux que la Force (`ability:<car>`, lue par `weaponAttackAbility`, comme la
 * Crosse des druides). Rien n'est stocké d'autre (règle 16).
 */

/** Les types qu'une arme naturelle peut infliger. */
export const TYPES_D_ARME_NATURELLE = ["bludgeoning", "piercing", "slashing"] as const;

export function frappeAvecArmeNaturelle(arme: { faces: number; damageType: string; finesse?: true }, caracDIncantation: Ability | undefined): WeaponData {
  // V4-197 (Dégâts bardiques) : une frappe « de finesse » se joue par la Dextérité, jamais par la caractéristique d'incantation.
  return {
    damageDice: `1d${arme.faces}`,
    damageType: arme.damageType,
    versatileDamageDice: null,
    properties: [PROPRIETE_MAINS_NUES, ...(arme.finesse ? ["finesse"] : caracDIncantation ? [proprieteDeCaracteristique(caracDIncantation)] : [])],
    isRanged: false,
    masteryKey: null,
  };
}
