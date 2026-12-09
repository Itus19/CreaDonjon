/**
 * V4-119 (esquisse B, choisie le 9 décembre) — l'Inspiration héroïque
 * dépensée pendant un tour solo. Règle 2024 : « vous pouvez la dépenser pour
 * relancer un dé juste après l'avoir lancé, et vous devez utiliser le nouveau
 * résultat ». Le d20 tombe, le tour s'arrête sur lui, la personne qui joue
 * relance ou garde. Les dés viennent du serveur (règle 8) : ces fonctions ne
 * lancent rien, elles reçoivent le nouveau d20.
 */

/** Les jets d'un d20 que l'on peut relancer : pas les dégâts, ni l'initiative du solo (qui n'attend pas). */
const RELANCABLES = new Set(["weapon_attack", "skill_check", "ability_check", "saving_throw"]);

/** Le tour s'arrête-t-il sur ce dé ? Avec l'inspiration, sur un d20 relançable, sauf un 20 (rien à gagner). */
export function offrirRelance(p: { kind: string; naturel: number; inspiration: number }): boolean {
  return RELANCABLES.has(p.kind) && p.naturel < 20 && p.inspiration >= 1;
}

export type RelanceTranchee = { natural: number; total: number; avant?: number; depense: boolean } | { refus: "no_inspiration" };

/**
 * La réponse à l'offre. `offre.total` porte déjà le modificateur et les dés
 * de bonus : seule la part du d20 change. Garder ne dépense rien.
 */
export function trancherRelance(p: { offre: { natural: number; total: number }; inspiration: number; relancer: boolean; nouveauD20: number }): RelanceTranchee {
  if (!p.relancer) return { natural: p.offre.natural, total: p.offre.total, depense: false };
  if (p.inspiration < 1) return { refus: "no_inspiration" };
  return { natural: p.nouveauD20, total: p.offre.total - p.offre.natural + p.nouveauD20, avant: p.offre.natural, depense: true };
}
