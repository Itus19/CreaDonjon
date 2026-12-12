import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { profilLegendaire, type TraitLu } from "@/src/core/rules/legendaires";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { zLegendaryActionsBlockData, zTraitsBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getCombatById, listCombatParticipants } from "@/src/server/repos/combats";
import { getCampaign } from "@/src/server/services/campaigns";
import { listRuleEntryBlocksByKeys } from "@/src/server/services/rules";

type TypedClient = SupabaseClient<Database>;

export type ProfilsLegendaires = Record<string, { budget: number; resistance: number | null }>;

/**
 * V4-115 (F3, esquisse A) — ce que chaque ligne d'un combat a de légendaire (budget par round, Résistances
 * par jour), pour les pastilles de l'écran d'initiative sans déplier la ligne. Les restes se lisent dans la
 * ligne (`resources_used`), côté écran.
 *
 * Coût (QUOTAS) : au choix d'un combat et quand ses lignes changent, jamais en boucle. Le combat, ses lignes,
 * la partie ; les fiches du catalogue en un lot (la chaîne de rulesets, une lecture par maillon) ; les blocs de
 * stats des lignes du wiki en une lecture. Réservé au MJ (la route vérifie l'accès).
 */
export async function lireProfilsLegendaires(supabase: TypedClient, p: { campaignId: string; combatId: string }): Promise<ProfilsLegendaires | null> {
  const combat = await getCombatById(supabase, p.combatId);
  if (!combat || combat.campaign_id !== p.campaignId) return null;
  const [lignes, campagne] = await Promise.all([listCombatParticipants(supabase, combat.id), getCampaign(supabase, p.campaignId)]);
  if (!campagne) return null;
  const cles = [...new Set(lignes.flatMap((l) => (l.source_kind === "statblock" && l.rule_key ? [l.rule_key] : [])))];
  const entites = [...new Set(lignes.flatMap((l) => (l.source_kind === "entity" && l.entity_id ? [l.entity_id] : [])))];
  const [duCatalogue, duWiki] = await Promise.all([
    // En anglais : seuls les nombres comptent, et la traduction coûterait une lecture de plus.
    cles.length > 0 ? listRuleEntryBlocksByKeys(supabase, campagne.worldId, cles, "en") : Promise.resolve<Awaited<ReturnType<typeof listRuleEntryBlocksByKeys>>>({}),
    entites.length > 0 ? listBlocksByTypeForEntities(supabase, entites, "statblock") : Promise.resolve([]),
  ]);

  const parCle = new Map<string, ReturnType<typeof profilLegendaire>>();
  for (const [cle, blocs] of Object.entries(duCatalogue)) {
    const legendaires = zLegendaryActionsBlockData.safeParse(blocs.find((b) => b.blockType === "legendary_actions")?.data);
    const traits = zTraitsBlockData.safeParse(blocs.find((b) => b.blockType === "traits")?.data);
    const lus: TraitLu[] = traits.success ? traits.data.traits.map((t) => ({ name: t.name, text: t.description, ...(t.id ? { id: t.id } : {}), ...(t.usage ? { usage: t.usage } : {}) })) : [];
    parCle.set(cle, profilLegendaire({ nbActions: legendaires.success ? legendaires.data.actions.length : 0, uses: legendaires.success ? legendaires.data.uses : undefined, traits: lus }));
  }
  const parEntite = new Map<string, ReturnType<typeof profilLegendaire>>();
  for (const b of duWiki) {
    const fiche = zStatblockBlockData.safeParse(b.data);
    if (fiche.success) parEntite.set(b.entity_id, profilLegendaire({ nbActions: fiche.data.legendary_actions.length, traits: fiche.data.traits }));
  }

  const out: ProfilsLegendaires = {};
  for (const l of lignes) {
    const profil = l.source_kind === "statblock" && l.rule_key ? parCle.get(l.rule_key) : l.entity_id ? parEntite.get(l.entity_id) : undefined;
    if (profil) out[l.id] = profil;
  }
  return out;
}
