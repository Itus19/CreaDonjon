import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { ddDeLEmbuscade } from "@/src/core/rules/illusionsDePnj";
import { modificateurJetPnj, NPC_CHECK_ACTIONS, resoudreJetPnj } from "@/src/core/rules/npcRolls";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { ouvrirLeCombat } from "@/src/server/services/embuscade";
import { serverRng } from "@/src/server/services/rng";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-198 — le personnage a suivi le bruit trompeur d'un PNJ hostile (`mondeDuTour` a retiré l'illusion) :
 * le PNJ l'attendait caché et attaque. Sa Discrétion (dé du serveur, fiche allégée) contre la Perception
 * passive du personnage : au-dessus, le personnage est surpris (désavantage à l'Initiative, ADR 0121).
 * Le combat s'ouvre ; rien si un combat tourne déjà.
 *
 * Coût (docs/QUOTAS.md), seulement quand un appât est suivi : sa fiche et sa page, puis l'ouverture du combat.
 */
export async function lAppatSeReferme(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; pcEntityId: string; locale: Locale; lanceurId: string; perceptionPassive: number }
): Promise<{ faits: string[]; combat: boolean }> {
  const [blocs, [page]] = await Promise.all([listBlocksByTypeForEntities(supabase, [p.lanceurId], "statblock"), listEntitiesByIds(supabase, [p.lanceurId])]);
  const fiche = zStatblockBlockData.safeParse(blocs[0]?.data);
  const mod = fiche.success ? modificateurJetPnj(fiche.data, NPC_CHECK_ACTIONS.se_cacher) : 0;
  const surpris = resoudreJetPnj(mod, ddDeLEmbuscade(p.perceptionPassive), serverRng).reussi;
  const nom = page?.name ?? "Un PNJ";
  const ouvert = await ouvrirLeCombat(supabase, { campaignId: p.campaignId, callerId: p.callerId, pcEntityId: p.pcEntityId, locale: p.locale, creatures: [p.lanceurId], noms: [nom], but: "vaincre", surpris });
  const fait = surpris ? `${nom} surgit de sa cachette : la voix était un piège.` : `Le personnage repère ${nom}, qui l'attendait à couvert : la voix était un piège.`;
  return { faits: ouvert.combat ? [fait, ...ouvert.faits] : [], combat: ouvert.combat };
}
