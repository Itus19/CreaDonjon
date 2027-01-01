import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Locale } from "@/src/i18n/request";
import type { Database } from "@/src/types/database";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getActiveCombatForCampaign } from "@/src/server/repos/combats";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import type { AideAuRituel } from "@/src/server/services/lieuxDeMagie";
import { reserveDeMagie, type Rituel } from "@/src/server/services/magieDuMonde";
import { canUserEditEntityById } from "@/src/server/services/permissions";

type TypedClient = SupabaseClient<Database>;
type Qui = { entityId: string; campaignId: string; userId: string; locale: Locale };

/**
 * V5-42 (§7.7) — qui peut prêter ses points à un rituel lancé depuis la fiche :
 * les autres personnages de la campagne qui savent canaliser, et dont l'appelant
 * tient la fiche (le MJ les tient toutes). Les PNJ présents, c'est le solo (V5-36).
 *
 * Coût (docs/QUOTAS.md) : à l'ouverture du volet « En rituel » et au lancer, la fiche de chaque autre personnage ; rien en sondage.
 */
export async function aidesALaTable(supabase: TypedClient, p: Qui): Promise<AideAuRituel[]> {
  const autres = (await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc && c.entity_id !== p.entityId);
  const aides = await Promise.all(
    autres.map(async (c): Promise<AideAuRituel | null> => {
      if (!(await canUserEditEntityById(supabase, { entityId: c.entity_id, userId: p.userId }))) return null;
      const ctx = await resolveCharacterActionContext(supabase, c.entity_id, p.campaignId, p.locale);
      const reserve = ctx?.competences?.magie ? await reserveDeMagie(supabase, ctx) : null;
      return ctx && reserve ? { entityId: c.entity_id, nom: ctx.entityName, key: reserve.key, reste: reserve.reste, depenses: reserve.depenses } : null;
    }),
  );
  return aides.filter((a) => a !== null);
}

export type RefusDeRituel = "en_combat" | "aide_absente";
export const REFUS_DE_RITUEL_FR: Readonly<Record<RefusDeRituel, string>> = {
  en_combat: "Un rituel prend des heures : pas pendant un combat.",
  aide_absente: "Une des personnes choisies ne peut pas prêter ses points à ce rituel.",
};

/** Le rituel demandé, avec les réserves relues ici : le client ne dit que qui et combien d'heures. */
export async function rituelDeLaTable(supabase: TypedClient, p: Qui & { heures: number; aides: readonly string[] }): Promise<Rituel | { refus: RefusDeRituel }> {
  const [combat, possibles] = await Promise.all([getActiveCombatForCampaign(supabase, p.campaignId), p.aides.length > 0 ? aidesALaTable(supabase, p) : []]);
  if (combat?.status === "running") return { refus: "en_combat" };
  const aides = [...new Set(p.aides)].map((id) => possibles.find((a) => a.entityId === id));
  return aides.every((a) => a !== undefined) ? { heures: p.heures, aides } : { refus: "aide_absente" };
}
