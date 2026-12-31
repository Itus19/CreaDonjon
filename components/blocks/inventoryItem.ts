import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { nomAssemble } from "@/src/i18n/butinFr";
import { nomCourant, nomPropreConnu } from "@/src/core/plume/nomDObjet";
import { refIdentity } from "./useReferenceChips";
import type { BlockReference } from "@/src/core/schemas/blocks/reference";

/** `label` non vide : `zInventoryItem` (variante en ligne) exige `z.string().min(1)` — un objet créé avec un libellé vide passait l'affichage local mais échouait silencieusement à l'enregistrement (400), ce qui donnait l'impression que « Ajouter un objet » ne faisait rien. */
export function newItem(): InventoryItem {
  return { id: crypto.randomUUID(), label: "Nouvel objet", qty: 1 };
}

// Verifie la valeur, pas seulement la presence de la cle : apres un
// changement de nature (setNature), l'ancienne cle peut rester presente
// avec une valeur `undefined` le temps d'un rendu, avant d'etre elaguee
// par Zod a l'enregistrement. Partage entre `InventoryBlockEditor`,
// `PlayableCharacterSheet` et `InventoryPanel` (V1-B4, V1-C18) — une seule
// definition des helpers d'objet d'inventaire, jamais une copie par ecran.
export function itemRef(item: InventoryItem): BlockReference | null {
  return (item as { ref?: BlockReference }).ref ?? null;
}

export function itemLabel(item: InventoryItem): string {
  if (item.artefact) return item.artefact.name;
  const label = (item as { label?: string }).label;
  if (label) return label;
  const ref = itemRef(item);
  if (ref) return ref.kind === "rule" ? nomAssemble(ref.key, item) : ref.id;
  return "";
}

/** Le nom à l'écran : celui d'un artefact d'abord (V4-51), puis celui de la fiche, puis le libellé. */
export function nomDeLigne(item: InventoryItem, chip: { found: boolean; name: string } | undefined): string {
  return chip?.found && !item.artefact ? nomAssemble(chip.name, item) : itemLabel(item);
}

/** V4-406 : le nom propre ou courant d'un objet assemblé, et celui de sa base, pour sa carte de butin (la facture se lit dessous). */
export function nomsDeLaCarte(item: InventoryItem, chips: ReadonlyMap<string, { found: boolean; name: string }>): { nom: string; base: string } {
  const ref = itemRef(item);
  const chip = ref ? chips.get(refIdentity(ref)) : undefined;
  const base = chip?.found ? chip.name : ref?.kind === "rule" ? ref.key : "label" in item ? item.label : itemLabel(item);
  return { nom: item.made ? (nomPropreConnu(item.made) ?? nomCourant(base, item.made)) : base, base };
}
