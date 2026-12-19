import { cleDeMunition } from "@/src/core/rules/armesEtArmures";
import { weaponDataFromBlock } from "@/src/core/rules/srdMapping";
import type { WeaponData } from "@/src/core/rules/srdMapping";
import { zWeaponBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import type { BlocDeRegle } from "@/lib/ui/initiative";
import type { ParametresJetCible } from "@/lib/ui/jetCibleOutil";

/**
 * V4-189 (esquisse A) — l'arme d'un jet ciblé, d'après le bloc `weapon` de sa fiche (déjà lu par l'écran), et les
 * munitions que le sac porte pour elle (une arme à distance). `undefined` : la fiche n'a pas de bloc d'arme lisible,
 * l'outil ne montre ni distance ni munitions. Aucune lecture.
 */
export function armeDuJet(cle: string, blocs: readonly BlocDeRegle[] | undefined, items: readonly InventoryItem[]): ParametresJetCible["arme"] {
  const bloc = blocs?.find((b) => b.blockType === "weapon");
  const lu = bloc ? zWeaponBlockData.safeParse(bloc.data) : null;
  if (!lu?.success) return undefined;
  const donnees = weaponDataFromBlock(lu.data);
  return { donnees, munitions: munitionsDuSac(cle, donnees, items) };
}

/** Les munitions que le sac porte pour cette arme ; `null` : l'arme n'en tire pas. */
export function munitionsDuSac(cle: string, donnees: WeaponData, items: readonly InventoryItem[]): number | null {
  const cleMun = donnees.isRanged ? cleDeMunition(cle, donnees.properties, undefined) : null;
  return cleMun ? items.reduce((n, i) => n + ("ref" in i && i.ref.kind === "rule" && i.ref.key === cleMun ? i.qty : 0), 0) : null;
}
