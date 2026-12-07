/**
 * V3.2-181 — la « nature » d'un lien du réseau : famille, amours, amitiés,
 * allégeances, lieux et biens, hostilités, et « autres » pour tout ce qui
 * n'est pas rangé. Noyau pur : le composant ne fait que dessiner la couleur.
 *
 * La table est écrite en toutes lettres (une clé de `RELATION_LABELS_FR` qui
 * manque ici fait échouer le test) ; un type inconnu tombe tout de même dans
 * « autres » plutôt que de casser l'écran.
 */

import type { RelationsGraph, RelationsGraphEdge } from "./buildRelationsGraph";

export const NATURES_LIEN = ["famille", "amours", "amities", "allegeances", "lieux", "hostilites", "autres"] as const;
export type NatureLien = (typeof NATURES_LIEN)[number];

export const NATURE_PAR_TYPE: Readonly<Record<string, NatureLien>> = {
  parent_of: "famille",
  child_of: "famille",
  sibling_of: "famille",
  half_sibling_of: "famille",
  adopted_by: "famille",
  adopted: "famille",
  ancestor_of: "famille",
  descendant_of: "famille",
  step_parent_of: "famille",
  step_child_of: "famille",
  married_to: "amours",
  partner_of: "amours",
  ex_partner_of: "amours",
  loves: "amours",
  loved_by: "amours",
  friend_of: "amities",
  mentor_of: "amities",
  apprentice_of: "amities",
  knows: "amities",
  serves: "allegeances",
  served_by: "allegeances",
  member_of: "allegeances",
  has_member: "allegeances",
  leads: "allegeances",
  led_by: "allegeances",
  employs: "allegeances",
  works_at: "lieux",
  part_of: "lieux",
  located_in: "lieux",
  contains: "lieux",
  origin_of: "lieux",
  originates_from: "lieux",
  owns: "lieux",
  owned_by: "lieux",
  created: "lieux",
  created_by: "lieux",
  carries: "lieux",
  carried_by: "lieux",
  rival_of: "hostilites",
  hates: "hostilites",
  hated_by: "hostilites",
  participated_in: "autres",
  had_participant: "autres",
  witnessed: "autres",
  witnessed_by: "autres",
};

export function natureDuType(relationType: string): NatureLien {
  return NATURE_PAR_TYPE[relationType] ?? "autres";
}

export function natureDuLien(edge: Pick<RelationsGraphEdge, "relationType">): NatureLien {
  return natureDuType(edge.relationType);
}

/**
 * La nature de chaque fiche : une voisine directe prend la nature de son lien
 * vers le centre (le premier, dans l'ordre des liens) ; une fiche plus
 * lointaine, celle de la voisine qui l'y relie. La fiche du centre n'a pas de
 * nature (absente du résultat).
 */
export function naturesDesFiches(graph: RelationsGraph): Map<string, NatureLien> {
  const degre = new Map(graph.nodes.map((n) => [n.id, n.degree]));
  const natures = new Map<string, NatureLien>();
  const maxDegre = Math.max(0, ...graph.nodes.map((n) => n.degree));
  for (let d = 1; d <= maxDegre; d++) {
    for (const node of graph.nodes) {
      if (node.degree !== d) continue;
      for (const e of graph.edges) {
        const autre = e.fromId === node.id ? e.toId : e.toId === node.id ? e.fromId : null;
        if (autre === null || degre.get(autre) !== d - 1) continue;
        natures.set(node.id, d === 1 ? natureDuLien(e) : (natures.get(autre) ?? "autres"));
        break;
      }
      if (!natures.has(node.id)) natures.set(node.id, "autres");
    }
  }
  return natures;
}
