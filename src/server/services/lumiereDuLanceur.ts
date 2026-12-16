import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Lighting } from "@/src/core/rules/perception";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { listCombatsForCampaign } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-110 (Maître des ombres) — la lumière à la place d'un personnage : en
 * combat, l'ambiante que le MJ a réglée ; hors combat, celle de la scène
 * (l'heure). La lumière qu'il porte lui-même (torche, Lumière) l'éclaire
 * vivement. Les lumières des AUTRES ne sont pas lues ici (`lumiereEnPlace`
 * les lit, mais relit les fiches qui appellent ce module). `null` sans
 * campagne ni scène : la condition ne se lit pas.
 * Coût : la liste des combats, sinon la scène.
 */
export async function lumiereDuLanceur(supabase: TypedClient, p: { campaignId: string | null; ctx: Pick<CharacterActionContext, "sheet" | "activeEffects"> }): Promise<Lighting | null> {
  if (!p.campaignId) return null;
  // V4-187 : la lanterne sourde (un faisceau, hors de la fiche) éclaire aussi qui la tient.
  if ((p.ctx.sheet.light && p.ctx.sheet.light.bright > 0) || p.ctx.activeEffects.some((e) => (e.faisceau?.bright ?? 0) > 0)) return "bright";
  const combat = (await listCombatsForCampaign(supabase, p.campaignId)).find((c) => c.status === "running");
  if (combat) return combat.lighting === "dim" || combat.lighting === "dark" ? combat.lighting : "bright";
  return (await getSceneState(supabase, p.campaignId))?.lighting ?? null;
}
