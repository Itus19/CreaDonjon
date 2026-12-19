import { limitAllows, recordUse, type TurnUsage } from "./rollWindow";

/** Une réduction de dégâts d'un dé lue sur la fiche (`sheet.damageReduction`, V4-195). */
export interface ReductionDeFiche {
  type: string;
  count: number;
  faces: number;
  label: string;
}

/** La clé du compte de tour (`turn_usage.once`) d'une réduction : une par type de dégâts. */
export function cleDeReduction(type: string): string {
  return `damage_reduction:${type}`;
}

/**
 * V4-195 (Résistance, le sort mineur) — « une fois par tour » à la table : les
 * réductions que le porteur peut encore employer à ce tour (`stamp`, `null` hors
 * combat : rien n'est compté), et le compte de tour qui note celles que ces
 * dégâts emploient. Sans `typesSubis` (l'appelant ne sait pas encore quels
 * dégâts tombent), le filtre joue mais rien n'est noté.
 */
export function reductionsDuTour<R extends ReductionDeFiche>(p: {
  reductions: readonly R[];
  usage: TurnUsage;
  stamp: string | null;
  typesSubis?: readonly string[];
}): { gardees: R[]; usage: TurnUsage | null } {
  const libres = p.reductions.filter((r) => limitAllows(p.usage, cleDeReduction(r.type), "turn", p.stamp));
  if (!p.typesSubis) return { gardees: libres, usage: null };
  const subis = new Set(p.typesSubis.map((t) => t.toLowerCase()));
  const gardees = libres.filter((r) => subis.has(r.type));
  if (gardees.length === 0 || p.stamp === null) return { gardees, usage: null };
  const usage = gardees.reduce((u, r) => recordUse(u, { key: cleDeReduction(r.type), reaction: false, stamp: p.stamp }), p.usage);
  return { gardees, usage };
}
