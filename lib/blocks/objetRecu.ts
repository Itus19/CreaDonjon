import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import type { BlockReference } from "@/src/core/schemas/blocks/reference";
import type { ItemReceives } from "@/src/core/schemas/rule-blocks/blocks";

function itemRef(item: InventoryItem): BlockReference | null {
  return (item as { ref?: BlockReference }).ref ?? null;
}

/**
 * V4-59 (ADR 0157) : ce qu'une ligne du sac attend encore. Un Parchemin de sort sans sort inscrit attend un sort ;
 * une Arme +1 encore seule (sa fiche magique en `ref`, sans base) attend une arme. Une ligne déjà complétée, ou un
 * objet qui ne reçoit rien : `null`.
 */
export function recuDeLaLigne(item: InventoryItem, objetsMagiques: Readonly<Record<string, { receives?: ItemReceives }>> | undefined): ItemReceives | null {
  const ref = itemRef(item);
  if (ref?.kind !== "rule" || !objetsMagiques) return null;
  if (item.magic) return null;
  const recoit = objetsMagiques[ref.key]?.receives;
  if (!recoit) return null;
  if (recoit === "spell") return item.spell ? null : "spell";
  return recoit;
}

/** Le patch de la ligne une fois le choix fait : le sort s'inscrit ; l'arme (l'armure) devient la base, la fiche magique passe en `magic`. */
export function ligneAvecLeRecu(recu: ItemReceives, ref: BlockReference, cle: string): Partial<InventoryItem> {
  if (recu === "spell") return { spell: { kind: "rule", key: cle } };
  return { ref: { kind: "rule", key: cle }, magic: ref } as Partial<InventoryItem>;
}
