import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { nouerLesLiens, type Harmonisation } from "@/src/core/rules/harmonisation";
import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { declencherApresLeGeste } from "@/src/server/services/maledictionsEtIdentification";
import { loadInventory, writeInventory } from "@/src/server/services/sacEcriture";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-51 (`specs/butin-procedural.md` §6) — un repos noue les liens voulus
 * depuis le dernier. Sans lien en attente dans le sac déjà lu, aucune lecture ;
 * sinon une lecture et une écriture du sac. Un sac changé entre-temps garde ses
 * liens en attente : ils se noueront au repos suivant. Rend les faits, en clair.
 */
export async function nouerAuRepos(
  supabase: TypedClient,
  p: { entityId: string; campaignId: string | null; actorUserId: string; repos: "short" | "long"; harmonisation: Harmonisation; sac: InventoryBlockData | undefined; nomDe: (item: InventoryItem) => string },
): Promise<string[]> {
  if (!p.sac?.items.some((i) => i.bonding)) return [];
  const sac = await loadInventory(supabase, p.entityId);
  const noues = sac ? nouerLesLiens(sac.data.items, p.harmonisation, p.repos) : null;
  if (!sac || !noues) return [];
  const faits: string[] = [];
  let items = noues.lignes;
  for (const lie of noues.noues) {
    faits.push(`Le lien avec ${p.nomDe(lie)} est noué.`);
    // V4-95 : se lier à un objet maudit déclenche sa malédiction.
    const maudit = await declencherApresLeGeste(supabase, { entityId: p.entityId, campaignId: p.campaignId, item: lie, geste: "attune" });
    if (maudit) {
      items = items.map((i) => (i.id === lie.id ? maudit.item : i));
      faits.push(maudit.fait);
    }
  }
  const ecrit = await writeInventory(supabase, sac, { ...sac.data, items }, p.actorUserId);
  if ("error" in ecrit) {
    console.error("Liens non noués au repos", p.entityId, ecrit.error);
    return ["Le sac a changé pendant le repos : les liens se noueront au prochain."];
  }
  return faits;
}
