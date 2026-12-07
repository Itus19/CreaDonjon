import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { estomper } from "@/src/core/rules/annees";
import { RELATIONSHIP_AXIS_KEYS, type RelationshipAxisKey } from "@/src/core/psyche/keys";

/**
 * ADR 0130 (2c) — L'héritage, choisi par l'auteur le 29 novembre : l'héritier
 * ou l'héritière reçoit tout ce qui reste au défunt (bourse, objets, dettes),
 * et les sentiments des PNJ envers le défunt passent à moitié. Fonctions
 * pures ; `soloHeritage.ts` les applique.
 */

/** Les liens d'un héritier créé exprès : enfant, frère ou sœur, apprenti·e. */
export const LIENS_D_HERITAGE = ["enfant", "fratrie", "apprenti"] as const;
export type LienDHeritage = (typeof LIENS_D_HERITAGE)[number];

/**
 * La moitié de chaque sentiment envers le défunt, arrondie vers zéro ; un axe
 * inconnu ou nul ne passe pas. V3.2-158 : après une absence de `mois` mois,
 * cette moitié s'estompe encore (de moitié tous les dix ans, `estomper`).
 */
export function axesHerites(axes: Readonly<Record<string, unknown>>, mois = 0): Partial<Record<RelationshipAxisKey, number>> {
  const herites: Partial<Record<RelationshipAxisKey, number>> = {};
  for (const cle of RELATIONSHIP_AXIS_KEYS) {
    const valeur = axes[cle];
    if (typeof valeur !== "number") continue;
    const moitie = estomper(Math.trunc(valeur / 2), mois);
    if (moitie !== 0) herites[cle] = moitie;
  }
  return herites;
}

/** Un identifiant libre dans `pris`, en ajoutant « -herite » (puis un numéro) au besoin. */
function libre(id: string, pris: Set<string>): string {
  if (!pris.has(id)) return id;
  let candidat = `${id}-herite`;
  for (let n = 2; pris.has(candidat); n++) candidat = `${id}-herite-${n}`;
  return candidat;
}

/**
 * Tout ce que portait le défunt passe à l'héritier : objets (déséquipés :
 * on ne revêt pas d'office l'armure d'un mort), conteneurs et bourse, pièces
 * maison comprises. Un identifiant déjà pris chez l'héritier est renommé, et
 * les conteneurs suivent. Le défunt n'a plus rien.
 */
export function fusionnerHeritage(heritier: InventoryBlockData, defunt: InventoryBlockData): { heritier: InventoryBlockData; defunt: InventoryBlockData; objets: number } {
  const pris = new Set(heritier.items.map((i) => i.id));
  const renomme = new Map<string, string>();
  const items: InventoryItem[] = defunt.items.map((item) => {
    const id = libre(item.id, pris);
    pris.add(id);
    renomme.set(item.id, id);
    return { ...item, id, ...(item.equipped !== undefined ? { equipped: false } : {}) };
  });
  const conteneursPris = new Set(heritier.containers.map((c) => c.id));
  const containers = defunt.containers.map((c) => {
    const id = libre(c.id, conteneursPris);
    conteneursPris.add(id);
    return { ...c, id, contains: c.contains.map((x) => renomme.get(x) ?? x) };
  });
  const a = heritier.currency;
  const b = defunt.currency;
  const extra: Record<string, number> = { ...(a.extra ?? {}) };
  for (const [cle, n] of Object.entries(b.extra ?? {})) extra[cle] = (extra[cle] ?? 0) + n;
  return {
    heritier: {
      ...heritier,
      items: [...heritier.items, ...items],
      containers: [...heritier.containers, ...containers],
      currency: { pp: a.pp + b.pp, gp: a.gp + b.gp, ep: a.ep + b.ep, sp: a.sp + b.sp, cp: a.cp + b.cp, ...(Object.keys(extra).length > 0 ? { extra } : {}) },
    },
    defunt: { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } },
    objets: items.length,
  };
}

/** Les relations du défunt, vues de lui : `out` quand il en est la source. */
export interface RelationDuDefunt {
  type: string;
  direction: "out" | "in";
  autre: string;
}

/** Qui peut hériter : ses enfants, ses frères et sœurs (demi compris), ses apprentis, vivants. Dans l'ordre des relations, sans doublon. */
export function heritiersPossibles(p: { relations: readonly RelationDuDefunt[]; morts: ReadonlySet<string> }): { id: string; lien: LienDHeritage }[] {
  const vus = new Set<string>();
  const heritiers: { id: string; lien: LienDHeritage }[] = [];
  for (const r of p.relations) {
    const lien: LienDHeritage | null =
      r.type === "parent_of" && r.direction === "out" ? "enfant" : r.type === "sibling_of" || r.type === "half_sibling_of" ? "fratrie" : r.type === "mentor_of" && r.direction === "out" ? "apprenti" : null;
    if (!lien || p.morts.has(r.autre) || vus.has(r.autre)) continue;
    vus.add(r.autre);
    heritiers.push({ id: r.autre, lien });
  }
  return heritiers;
}

/** Le type de relation écrit, du défunt vers un héritier créé pour l'occasion. */
export function relationDHeritage(lien: LienDHeritage): "parent_of" | "sibling_of" | "mentor_of" {
  return lien === "enfant" ? "parent_of" : lien === "fratrie" ? "sibling_of" : "mentor_of";
}
