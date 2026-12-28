/** Une créature du combat, telle que l'écran la sait (vue du MJ ou de la joueuse). */
export interface CreatureDuCombat {
  id: string;
  label: string;
  camp: "ally" | "enemy";
  /** Position sur le plan, en mètres ; `null` : pas de plan, ou pas encore posée. */
  pos: { x: number; y: number } | null;
  abattu: boolean;
}

/**
 * Les autres créatures adverses à `rayonM` ou moins de la cible. Sans plan (la cible n'a pas de position),
 * toutes les autres ; avec un plan, une créature non posée est écartée (sa distance est inconnue).
 */
export function creaturesAutour(creatures: readonly CreatureDuCombat[], cibleId: string, rayonM: number): CreatureDuCombat[] {
  const cible = creatures.find((c) => c.id === cibleId);
  const autres = creatures.filter((c) => c.id !== cibleId && c.camp === "enemy" && !c.abattu);
  if (!cible || cible.pos === null) return autres;
  const origine = cible.pos;
  return autres.filter((c) => c.pos !== null && Math.hypot(c.pos.x - origine.x, c.pos.y - origine.y) <= rayonM);
}
