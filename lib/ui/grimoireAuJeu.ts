import type { AtelierDeMagieVu, SortDuGrimoire } from "@/src/server/services/atelierDeMagie";

/** V5-42 — ce qu'un bouton de sort montre quand il se paie en points. */
export interface SortEnPoints {
  points: number;
  attaque: number;
  dd: number;
  /** Au-dessus de ce qu'il maîtrise : le DD de la Volonté pour le forcer. */
  force?: number;
  /** Pourquoi il ne peut pas partir. */
  bloque?: "sans_points" | "hors_atteinte";
}
export interface GrimoireAuJeu {
  sorts: Readonly<Record<string, SortEnPoints>>;
  reserve: { reste: number; max: number } | null;
}

const bloque = (s: Pick<SortDuGrimoire, "points" | "effort">, reste: number | null): Pick<SortEnPoints, "bloque"> =>
  s.effort.geste === "refus" ? { bloque: "hors_atteinte" } : reste === null || s.points > reste ? { bloque: "sans_points" } : {};

export function grimoireAuJeu(vu: Pick<AtelierDeMagieVu, "grimoire" | "reserve">): GrimoireAuJeu {
  const reste = vu.reserve?.reste ?? null;
  return {
    reserve: vu.reserve,
    sorts: Object.fromEntries(vu.grimoire.map((s): [string, SortEnPoints] => [s.key, { points: s.points, attaque: s.attaque, dd: s.dd, ...(s.effort.geste === "forcer" ? { force: s.effort.dd } : {}), ...bloque(s, reste) }])),
  };
}
