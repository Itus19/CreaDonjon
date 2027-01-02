import { ORIGINE_PRIERE } from "@/src/core/rules/castableSpells";
import type { SpellcastingBlockData } from "@/src/core/schemas/blocks/spellcasting";
import type { AtelierDeMagieVu, SortDuGrimoire } from "@/src/server/services/atelierDeMagie";

/** V5-42 — ce qu'un bouton de sort montre quand il se paie en points. */
export interface SortEnPoints {
  points: number;
  /** Le coût qu'on compare au plafond, et de combien il le dépasse (0 : il tient dessous). */
  cout: number;
  depasse: number;
  attaque: number;
  dd: number;
  /** Au-dessus de ce qu'il maîtrise : le DD de la Volonté pour le forcer. */
  force?: number;
  /** Pourquoi il ne peut pas partir. */
  bloque?: "sans_points" | "hors_atteinte" | "sans_faveur" | "sans_credit";
}
export interface GrimoireAuJeu {
  sorts: Readonly<Record<string, SortEnPoints>>;
  reserve: { reste: number; max: number } | null;
  /** V5-34, V5-35 : les sorts que ses dieux ou sa puissance lui prêtent, absents de la page. */
  prieres?: readonly string[];
}

const bloque = (s: Pick<SortDuGrimoire, "points" | "effort">, reste: number | null): Pick<SortEnPoints, "bloque"> =>
  s.effort.geste === "refus" ? { bloque: "hors_atteinte" } : reste === null || s.points > reste ? { bloque: "sans_points" } : {};

export function grimoireAuJeu(vu: Pick<AtelierDeMagieVu, "grimoire" | "reserve" | "prieres" | "prets">): GrimoireAuJeu {
  const reste = vu.reserve?.reste ?? null;
  const enPoints = (s: SortDuGrimoire): SortEnPoints => ({ points: s.points, cout: s.cout, depasse: s.effort.geste === "libre" ? 0 : s.effort.de, attaque: s.attaque, dd: s.dd, ...(s.effort.geste === "forcer" ? { force: s.effort.dd } : {}) });
  const { prieres, prets } = vu;
  const empruntes = [...(prieres?.sorts ?? []), ...(prets?.sorts ?? [])].map((s) => s.key);
  return {
    reserve: vu.reserve,
    sorts: Object.fromEntries([
      ...vu.grimoire.map((s): [string, SortEnPoints] => [s.key, { ...enPoints(s), ...bloque(s, reste) }]),
      ...(prieres?.sorts ?? []).map((s): [string, SortEnPoints] => [s.key, { ...enPoints(s), ...(s.points > prieres!.faveur ? { bloque: "sans_faveur" as const } : {}) }]),
      ...(prets?.sorts ?? []).map((s): [string, SortEnPoints] => [s.key, { ...enPoints(s), ...(s.points > prets!.credit ? { bloque: "sans_credit" as const } : {}) }]),
    ]),
    ...(empruntes.length > 0 ? { prieres: empruntes } : {}),
  };
}

const SANS_SORT: SpellcastingBlockData = { __v: 1, sources: [], known: [], prepared: [], slot_override: null };
/** V5-34 — les sorts de la page et les prières du moment, pour les boutons qui les lancent ; jamais à enregistrer. */
export const avecLesPrieres = (page: SpellcastingBlockData | undefined, grimoire: GrimoireAuJeu | null): SpellcastingBlockData | undefined =>
  !grimoire?.prieres?.length ? page : { ...(page ?? SANS_SORT), known: [...(page?.known ?? []).filter((k) => k.ref.kind !== "rule" || !grimoire.prieres!.includes(k.ref.key)), ...grimoire.prieres.map((key) => ({ ref: { kind: "rule" as const, key }, origin: ORIGINE_PRIERE }))] };
