import type { Facture } from "../core/butin/recette";
import { nomCourant, nomPropreConnu } from "../core/plume/nomDObjet";
import type { InventoryItem } from "../core/schemas/blocks/inventory";

/** V4-401 — les mots d'un objet assemblé (`specs/butin-procedural.md` §3, §4 et §8). */
export const FACTURE_LABELS_FR: Record<Facture, string> = {
  crude: "facture grossière",
  common: "facture courante",
  careful: "facture soignée",
  fine: "facture fine",
  master: "facture de maître",
  masterpiece: "chef-d'œuvre",
};

/**
 * Le nom d'une ligne d'après celui de sa base (V4-405) : « Hachette de fer », « Épée longue ardente d'argent (facture
 * fine) ». La facture courante ne se dit pas ; un objet dont on connaît le nom propre le porte devant.
 */
export function nomAssemble(base: string, item: Pick<InventoryItem, "made">): string {
  const { made } = item;
  if (!made) return base;
  const nom = nomCourant(base, made);
  const propre = nomPropreConnu(made);
  if (propre) return `${propre} (${nom[0]!.toLocaleLowerCase("fr")}${nom.slice(1)})`;
  return made.craft === "common" ? nom : `${nom} (${FACTURE_LABELS_FR[made.craft]})`;
}
