/**
 * V4-197 — les collèges du barde du Manuel (Danse, Vaillance), en fonctions PURES. Les règles elles-mêmes
 * sont de la donnée personnelle (jamais dans Git) ; ici, seules les briques que le moteur lit.
 */

/**
 * Attaque supplémentaire du collège de la Vaillance (cible `attack_action.cantrip`) : un sort mineur d'une action
 * se lance à la place de l'une des attaques de l'action Attaque. Il se paie donc comme une attaque (`attack`) :
 * il ouvre l'action Attaque, ou prend une attaque qui reste. Un autre sort, ou un sort mineur d'action Bonus,
 * garde son coût.
 */
export function coutDuSortMineur<C extends string>(fiche: { cantripInAttack?: true | boolean }, sort: { cantrip: boolean; cost: C }): C | "attack" {
  return fiche.cantripInAttack === true && sort.cantrip && (sort.cost === "action" || sort.cost === "magic") ? "attack" : sort.cost;
}

/**
 * V4-197 (Magie de guerre et Magie de guerre améliorée du Chevalier occulte) — ce que coûte un sort d'une action
 * dans l'action Attaque : un sort mineur prend une attaque (`attack_action.cantrip`) ; un sort de niveau 1 à
 * `spellInAttack.maxLevel` en prend deux (`attack_action.spell_two_attacks`). Un autre sort garde son coût.
 */
export function coutDuSortDansLAttaque<C extends string>(
  fiche: { cantripInAttack?: true | boolean; spellInAttack?: { maxLevel: number } },
  sort: { niveau: number; cost: C },
): { kind: C | "attack"; attaques?: 2 } {
  const dUneAction = sort.cost === "action" || sort.cost === "magic";
  if (dUneAction && sort.niveau === 0 && fiche.cantripInAttack === true) return { kind: "attack" };
  if (dUneAction && sort.niveau >= 1 && fiche.spellInAttack && sort.niveau <= fiche.spellInAttack.maxLevel) return { kind: "attack", attaques: 2 };
  return { kind: sort.cost };
}

/** L'usage du tour daté quand un sort d'une action est lancé (Magie de guerre le lit). */
export const ONCE_SORT_D_ACTION = "sort:action";

/**
 * Magie de guerre du collège de la Vaillance (cible `bonus_attack.after_action_spell`) : après avoir lancé un sort
 * d'une action ce tour, une attaque d'arme se paie par l'action Bonus — quand l'action est prise et qu'aucune
 * attaque de l'action Attaque ne reste (sinon l'attaque se paie comme d'habitude).
 */
/**
 * V4-197 (Maître télékinétique) : concentré sur un sort qui l'accorde, l'attaque d'arme se paie par l'action Bonus
 * une fois l'action et ses attaques épuisées. Une seule : l'action Bonus ne se paie qu'une fois.
 */
export function attaqueEnBonusPendantLaConcentration(budget: { action: number; bonus: number; attacks: number; extraNotMagic: number }): boolean {
  return budget.attacks <= 0 && budget.action <= 0 && budget.extraNotMagic <= 0 && budget.bonus > 0;
}

export function attaqueEnBonusApresUnSort(budget: { action: number; bonus: number; attacks: number; extraNotMagic: number }, once: Readonly<Record<string, string>>, stamp: string): boolean {
  return once[ONCE_SORT_D_ACTION] === stamp && budget.attacks <= 0 && budget.action <= 0 && budget.extraNotMagic <= 0 && budget.bonus > 0;
}

/** L'usage du tour daté quand une Inspiration bardique se dépense par l'action ou l'action Bonus (Frappes agiles). */
export const ONCE_FRAPPE_AGILE = "frappe-agile";

/**
 * Frappes agiles du collège de la Danse (cible `unarmed_strike.after_bardic_inspiration`) : dépenser une Inspiration
 * bardique par l'action ou l'action Bonus de son tour offre une frappe à mains nues dans ce même geste. La frappe
 * qui suit, ce tour, ne coûte rien ; une seule par Inspiration. `frappee` marque la frappe déjà faite.
 */
export function frappeAgileOfferte(once: Readonly<Record<string, string>>, stamp: string): boolean {
  return once[ONCE_FRAPPE_AGILE] === stamp;
}

/** La frappe offerte jouée : sa date change, une autre Inspiration en rouvrira une. */
export function frappeAgileJouee(once: Readonly<Record<string, string>>, stamp: string): Record<string, string> {
  return frappeAgileOfferte(once, stamp) ? { ...once, [ONCE_FRAPPE_AGILE]: `${stamp}|faite` } : { ...once };
}

/** L'Inspiration se dépense dans ce geste, par l'action ou l'action Bonus (pas une réaction, hors de son tour). */
export function ouvreUneFrappeAgile(fiche: { agileStrikes?: true | boolean }, geste: { cost: string; spend: readonly { key: string; amount: number }[] }): boolean {
  return fiche.agileStrikes === true && (geste.cost === "action" || geste.cost === "bonus" || geste.cost === "magic") && geste.spend.some((s) => s.key === "bardic-inspiration" && s.amount > 0);
}
