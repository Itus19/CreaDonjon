import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { zGeneratedWorldBlockData, type GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import { listBlocksByTypeForEntities, type BlockRow } from "@/src/server/repos/blocks";
import { updateBlockContent } from "@/src/server/services/blocks";

/** La carte telle que `lireLaCarte` la rend. */
export interface CarteDuMonde {
  timelineId: string;
  block: BlockRow;
  map: GeneratedWorldBlockData;
}

/**
 * V4-43, V4-45 — La carte du monde (bloc `generated_world`) retient une page
 * qui vient de naître. Deux relectures au plus si un autre geste l'a changée
 * entre-temps ; `deja` : la page y est, il n'y a rien à écrire.
 */
export async function retenirSurLaCarte(
  supabase: SupabaseClient<Database>,
  p: { carte: CarteDuMonde; userId: string; deja: (map: GeneratedWorldBlockData) => boolean; changer: (map: GeneratedWorldBlockData) => GeneratedWorldBlockData }
): Promise<boolean> {
  let courant = p.carte.block;
  for (let essai = 0; essai < 3; essai++) {
    const base = essai === 0 ? p.carte.map : zGeneratedWorldBlockData.parse(courant.data);
    if (p.deja(base)) return true;
    const ecrit = await updateBlockContent(supabase, { id: courant.id, expectedVersion: courant.version, display: courant.display, data: p.changer(base), visibilityLevel: courant.visibility_level, visibilityScopeId: courant.visibility_scope_id, changedBy: p.userId, sansRevision: true });
    if (ecrit.ok) return true;
    if (ecrit.reason !== "conflict") return false;
    const [relu] = await listBlocksByTypeForEntities(supabase, [p.carte.timelineId], "generated_world");
    if (!relu) return false;
    courant = relu;
  }
  return false;
}
