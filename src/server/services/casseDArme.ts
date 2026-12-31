import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { briserUnExemplaire, seBrise } from "@/src/core/butin/objetAssemble";
import { itemLabel, type CharacterActionContext } from "@/src/server/services/characterActions";
import { modifierLeSac } from "@/src/server/services/sacEcriture";

/**
 * V4-401 (specs/butin-procedural.md §3) — une arme fragile ou grossière se brise sur un 1 naturel : elle quitte le sac,
 * et le journal le dit. `null` : elle tient. `inventaireAvant` va au journal du tour, pour « Annuler ce tour ».
 *
 * Coût : rien, sauf le jour où elle casse : une lecture et une écriture du sac.
 */
export async function casserLArme(
  supabase: SupabaseClient<Database>,
  p: { ctx: Pick<CharacterActionContext, "entityId" | "entityName" | "inventoryData" | "ruleNameByKey">; callerId: string; itemId: string | null | undefined; naturel: number },
): Promise<{ fait: string; inventaireAvant: CharacterActionContext["inventoryData"] } | null> {
  const avant = p.ctx.inventoryData;
  const item = avant?.items.find((i) => i.id === p.itemId);
  if (!item || !seBrise(item, p.naturel)) return null;
  const nom = itemLabel(item, p.ctx.ruleNameByKey) || "l'arme";
  const ecrit = await modifierLeSac(supabase, { entityId: p.ctx.entityId, actorUserId: p.callerId, changer: (inv) => briserUnExemplaire(inv, item.id) });
  if (!ecrit || "error" in ecrit) {
    console.error("V4-401 : l'arme brisée n'a pas quitté le sac", p.ctx.entityId, item.id, ecrit && "error" in ecrit ? ecrit.error : "sac introuvable");
    return { fait: `${nom} se brise dans la main de ${p.ctx.entityName} ; le sac n'a pas pu changer, elle est à retirer à la main.`, inventaireAvant: avant };
  }
  return { fait: `${nom} se brise dans la main de ${p.ctx.entityName}.`, inventaireAvant: avant };
}
