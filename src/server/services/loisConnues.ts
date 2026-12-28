import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { editsConnus, estUneFacetteDEdit, phraseDeLEdit } from "@/src/core/economie/politiques";
import { politiquesDeLaVille, zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { DELITS, loiDeLaVille, loisConnues, nomDuDelit, peineEnMots, peinesGroupees } from "@/src/core/worldgen/loi";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";

type TypedClient = SupabaseClient<Database>;

/** Une peine et les délits qui la valent, en mots. */
export interface LoiConnue {
  peine: string;
  delits: string[];
}

/** Ce que la page d'une ville montre de ses lois. */
export interface LoisDeLaVille {
  lois: LoiConnue[];
  /** D'autres délits ont une peine que le personnage ignore. */
  resteAApprendre: boolean;
  /** V4-87 : ce qu'il sait de ce que l'État règle du commerce. */
  commerce: string[];
}

/**
 * V4-47 — Les lois d'une ville que le personnage connaît, par peine. Le bloc
 * « Ville » est réservé au MJ : seules les peines des délits appris partent
 * vers l'écran (règle absolue 5). `null` : il n'en connaît aucune, ou ce lieu
 * n'est pas une ville.
 *
 * Coût (docs/QUOTAS.md) : une lecture des facettes, et une du bloc seulement
 * quand une loi est connue ; pour les seules pages de lieux d'une partie.
 */
export async function lireLesLoisConnues(supabase: TypedClient, p: { campaignId: string; entityId: string; userId: string }): Promise<LoisDeLaVille | null> {
  const facettes = (await listFacetDiscoveries(supabase, { campaignId: p.campaignId, entityIds: [p.entityId], userId: p.userId })).get(p.entityId);
  const connus = loisConnues(facettes ?? []);
  const unEdit = [...(facettes ?? [])].some(estUneFacetteDEdit);
  if (connus.length === 0 && !unEdit) return null;
  const [bloc] = await listBlocksByTypeForEntities(supabase, [p.entityId], "settlement");
  const ville = bloc ? zSettlementBlockData.safeParse(bloc.data) : null;
  if (!ville?.success) {
    if (ville) console.error("Bloc settlement illisible, lois non montrées", p.entityId, ville.error.issues);
    return null;
  }
  const { peines } = loiDeLaVille(ville.data);
  const lois = peinesGroupees(Object.fromEntries(connus.map((d) => [d, peines[d]]))).map(({ peine, delits }) => ({ peine: peineEnMots(peine), delits: delits.map(nomDuDelit) }));
  const commerce = editsConnus(facettes ?? [], politiquesDeLaVille(ville.data)).map(phraseDeLEdit);
  // L'édit appris a pu être levé depuis.
  if (lois.length === 0 && commerce.length === 0) return null;
  return { lois, commerce, resteAApprendre: connus.length < DELITS.length };
}
