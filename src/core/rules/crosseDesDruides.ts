import type { Ability } from "./abilities";
import type { WeaponData } from "./srdMapping";

/**
 * V4-195 — Crosse des druides (SRD 5.2.1), en fonctions PURES. Le sort pose sur
 * son lanceur un effet qui dure (cibles `spell_weapon.die` et `spell_weapon.count`,
 * le dé selon son niveau) ; la fiche le lit (`armeDeSort`). Le gourdin ou le bâton
 * de combat qu'il tient frappe alors avec ce dé, et par sa caractéristique
 * d'incantation quand elle vaut mieux que la Force. Rien n'est stocké d'autre
 * (règle 16) : l'arme se relit à chaque jet.
 */

/** Les armes que le sort imprègne : un gourdin ou un bâton de combat. */
export const ARMES_DE_LA_CROSSE: readonly string[] = ["club", "quarterstaff"];

/** La propriété que porte l'arme : sa caractéristique d'attaque et de dégâts peut être celle-ci (lue par `weaponAttackAbility`). */
export function proprieteDeCaracteristique(a: Ability): string {
  return `ability:${a}`;
}

/** L'arme telle qu'elle frappe sous le sort : un gourdin ou un bâton prend le dé du sort et la caractéristique d'incantation ; une autre reste telle quelle. */
export function sousLaCrosse(weapon: WeaponData, cleDeLArme: string, crosse: { count: number; faces: number; damageType?: string } | undefined, caracDIncantation: Ability | undefined): WeaponData {
  if (!crosse || !caracDIncantation || !ARMES_DE_LA_CROSSE.includes(cleDeLArme)) return weapon;
  const de = `${crosse.count}d${crosse.faces}`;
  return {
    ...weapon,
    damageDice: de,
    // « Le dé de dégâts de l'arme passe à d8 » : à deux mains aussi.
    versatileDamageDice: weapon.versatileDamageDice === null ? null : de,
    properties: [...weapon.properties, proprieteDeCaracteristique(caracDIncantation)],
    // Posé avec la variante « dégâts de force » (`spell_weapon.force`), le coup est de force.
    ...(crosse.damageType ? { damageType: crosse.damageType } : {}),
  };
}

/**
 * V4-195 — « des dégâts de force ou les dégâts normaux de l'arme, à votre convenance » : à chaque coup. Vrai si l'arme
 * frappe sous le sort (un gourdin ou un bâton, le sort actif) : le coup peut alors être de force.
 */
export function frappeSousLaCrosse(cleDeLArme: string, crosse: { count: number; faces: number } | undefined): boolean {
  return crosse !== undefined && ARMES_DE_LA_CROSSE.includes(cleDeLArme);
}

/** V4-195 — la phrase du solo choisit les dégâts de force (« en force », « dégâts de force »), pas « de toutes mes forces ». */
export function choisitLaForce(phrase: string): boolean {
  return /(d[ée]g[âa]ts?|coup|frappe)s? de force|en force\b|\bforce magique/i.test(phrase);
}
