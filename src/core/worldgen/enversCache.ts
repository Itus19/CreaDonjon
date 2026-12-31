import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";

/**
 * V4-339 (`specs/societes.md` §6.9, règle 5) — ce que la page d'une ville peut
 * dire à qui n'est pas MJ : la loi, jamais l'envers. Le bloc naît réservé au
 * MJ ; s'il est rendu visible, tout ceci en est retiré avant l'envoi, champ
 * par champ, et non masqué à l'écran. Module PUR.
 */

/** Une fidélité gardée en secret : sa trace dirait qu'on résiste ici. */
const TRACES_CACHEES: ReadonlySet<string> = new Set(["hidden_resistance"]);
/** La compagnie de l'ombre, et ceux qui vivent de l'interdit ou le fuient. */
const INSTITUTIONS_CACHEES: ReadonlySet<string> = new Set(["smugglers"]);
const BANDES_CACHEES: ReadonlySet<string> = new Set(["contrebandiers", "fugitifs"]);

export function villeSansLEnvers(s: SettlementBlockData): SettlementBlockData {
  const h = s.history_present;
  if (!h) return s;
  return {
    ...s,
    history_present: {
      ...h,
      ...(h.shadow ? { shadow: {} } : {}),
      ...(h.faiths ? { faiths: h.faiths.filter((f) => f.status !== "hidden") } : {}),
      ...(h.traces ? { traces: h.traces.filter((t) => !TRACES_CACHEES.has(t.key)) } : {}),
      ...(h.bands ? { bands: h.bands.filter((b) => !BANDES_CACHEES.has(b.genre)) } : {}),
      ...(h.society ? { society: { classes: h.society.classes, institutions: h.society.institutions.filter((i) => !INSTITUTIONS_CACHEES.has(i.key)) } } : {}),
      // Combien de gens en vivent ne se lit sur aucune affiche ; la loi, si.
      ...(h.vice ? { vice: { ...h.vice, users: 0, weight: 0 } } : {}),
      // Un murmure n'est pas public.
      ...(h.politics?.contests ? { politics: { ...h.politics, contests: h.politics.contests.filter((c) => c.degree > 0) } } : {}),
    },
  };
}

/** Pour un bloc lu en base ; une ville que le schéma ne lit pas part sans son histoire, plutôt que telle quelle. */
export function blocSansLEnvers(blockType: string, data: unknown): unknown {
  if (blockType !== "settlement") return data;
  const lu = zSettlementBlockData.safeParse(data);
  if (lu.success) return villeSansLEnvers(lu.data);
  const { history_present: _cache, ...reste } = (data ?? {}) as Record<string, unknown>;
  void _cache;
  return reste;
}
