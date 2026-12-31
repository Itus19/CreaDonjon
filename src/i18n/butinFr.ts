import type { Facture } from "../core/butin/recette";
import { matiereCourante, TABLES_DU_BUTIN } from "../core/butin/tables";
import type { InventoryItem } from "../core/schemas/blocks/inventory";

/** V4-401 — les mots d'un objet assemblé (`specs/butin-procedural.md` §3 et §4). */
export const FACTURE_LABELS_FR: Record<Facture, string> = {
  crude: "facture grossière",
  common: "facture courante",
  careful: "facture soignée",
  fine: "facture fine",
  master: "facture de maître",
  masterpiece: "chef-d'œuvre",
};

/**
 * Le nom d'une ligne d'après celui de sa base : « Épée longue (acier, facture fine) ». Ce qui est ordinaire (la matière
 * courante, la facture courante) ne se dit pas ; un objet nommé porte son nom. V4-405 écrira les vrais noms.
 */
export function nomAssemble(base: string, item: Pick<InventoryItem, "made"> & { ref?: { kind: string; key?: string } }): string {
  const { made, ref } = item;
  if (!made) return base;
  if (made.name) return `${made.name} (${base})`;
  const cle = ref?.kind === "rule" ? (ref.key ?? "") : "";
  const matiere = made.material === matiereCourante(cle) ? null : TABLES_DU_BUTIN.matieres.get(made.material)?.name;
  const mots = [matiere, made.craft === "common" ? null : FACTURE_LABELS_FR[made.craft]].filter((m): m is string => Boolean(m));
  return mots.length > 0 ? `${base} (${mots.join(", ")})` : base;
}
