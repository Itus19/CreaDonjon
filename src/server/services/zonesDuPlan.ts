import "server-only";
import { zonesCacheesA } from "@/src/server/services/solPiegeTable";
import { estLumiereDeSort, SORTS_A_COUVRIR, type CouvertureOfferte } from "@/src/core/rules/objetCouvert";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { parseTableSettings, planVisibleAuxJoueuses } from "@/src/core/campaigns/tableSettings";
import { getCombatById, listCombatParticipants, listPlayerCombatViewRows } from "@/src/server/repos/combats";
import { getClaimedCharacterEntityId, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { checkCombatAccess } from "@/src/server/services/combats";
import { readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { pastilleDeConduite } from "@/src/core/rules/conduite";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { effetsDuCombat, porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";
import { estEnFeu, estObjetPose, ramassagesDesLignes, type RamassageDuPlan, extinctionsDesLignes, liberationsDesLignes, retensionsDesLignes, reveilsDesLignes, incendiesDesLignes, type IncendieDuPlan, couverturesDesLignes, zonesDuPlan, type ReveilDuPlan, type ExtinctionDuPlan, type LiberationDuPlan, type RetensionDuPlan, type ZoneDuPlan } from "@/src/server/services/zonesLecture";

/** V4-195 — une couverture offerte à une ligne (« Couvrir {objet} »). */
export type CouvertureDuPlan = CouvertureOfferte & { participantId: string };

type TypedClient = SupabaseClient<Database>;

/** V4-114 (esquisse table A) — la conduite imposée qu'une ligne suit, en une pastille (le MJ seul). */
export interface ConduiteDeLigne {
  participantId: string;
  texte: string;
}

/** Les pastilles de conduite des lignes, d'après les effets déjà lus : aucune lecture de plus. */
export function conduitesDesLignes(effets: readonly ActiveDurableEffect[], lignes: readonly CombatParticipantRow[], pcIds: ReadonlySet<string>): ConduiteDeLigne[] {
  const out: ConduiteDeLigne[] = [];
  for (const l of lignes) {
    const cle = porteurDeLaLigne(l, pcIds);
    for (const e of effets) {
      if (e.bearer !== cle) continue;
      const texte = pastilleDeConduite(e);
      if (texte) out.push({ participantId: l.id, texte });
    }
  }
  return out;
}

/**
 * V4-108 (esquisse A) — les zones qui durent d'un combat, pour le plan. Le MJ
 * lit tout ; une joueuse, membre de la campagne, lit par la vue filtrée et la
 * lecture signée du moteur, et ne reçoit que les zones dont le jeton central
 * est dans sa vue. Coût (QUOTAS) : le combat, ses lignes, ses effets.
 * Avec elles, les libérations offertes (Toile) : toutes au MJ, la sienne à
 * une joueuse ; calculées sur les mêmes lectures, sans requête de plus.
 * V4-132 : de même, « Éteindre les flammes » pour les lignes en feu, et les
 * pièges refermés à retendre, et les objets posés à ramasser.
 */
export async function lireZonesDuPlan(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; userId: string },
): Promise<{ ok: true; zones: ZoneDuPlan[]; liberations: LiberationDuPlan[]; extinctions: ExtinctionDuPlan[]; retensions: RetensionDuPlan[]; ramassages: RamassageDuPlan[]; conduites: ConduiteDeLigne[]; reveils: ReveilDuPlan[]; incendies: IncendieDuPlan[]; couvertures: CouvertureDuPlan[] } | { ok: false; reason: "not_found" }> {
  const combat = await getCombatById(supabase, p.combatId);
  if (!combat || combat.campaign_id !== p.campaignId) return { ok: false, reason: "not_found" };
  const pcIds = new Set((await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const gm = (await checkCombatAccess(supabase, { userId: p.userId, campaignId: p.campaignId, combatId: p.combatId })) === "ok";
  if (gm) {
    const lignes = await listCombatParticipants(supabase, combat.id);
    const effets = await effetsDuCombat(supabase, { campaignId: p.campaignId, combatId: combat.id, participants: lignes, pcEntityIds: pcIds, callerIsGm: true });
    return { ok: true, zones: zonesDuPlan(effets, lignes, pcIds, undefined, true, () => true), liberations: liberationsDesLignes(effets, lignes, pcIds, lignes), extinctions: extinctionsDesLignes(effets, pcIds, lignes), retensions: retensionsDesLignes(effets, lignes, pcIds, lignes), ramassages: ramassagesDesLignes(effets, lignes, pcIds, lignes), conduites: conduitesDesLignes(effets, lignes, pcIds), reveils: reveilsDesLignes(effets, lignes, pcIds, lignes), incendies: incendiesDesLignes(effets, lignes, pcIds, lignes), couvertures: couverturesDesLignes(effets, lignes, pcIds, lignes) };
  }
  const vue = await listPlayerCombatViewRows(supabase, combat.id);
  if (!vue) return { ok: false, reason: "not_found" };
  // V4-174 : plan caché aux joueuses à distance, ses zones le sont aussi.
  const campagne = await getCampaignById(supabase, p.campaignId);
  if (!campagne || !planVisibleAuxJoueuses(parseTableSettings(campagne.table_settings))) return { ok: true, zones: [], liberations: [], extinctions: [], retensions: [], ramassages: [], conduites: [], reveils: [], incendies: [], couvertures: [] };
  const visibles = new Set(vue.filter((r) => r.pos_x !== null && r.pos_y !== null).map((r) => r.id));
  if (visibles.size === 0) return { ok: true, zones: [], liberations: [], extinctions: [], retensions: [], ramassages: [], conduites: [], reveils: [], incendies: [], couvertures: [] };
  const lignes = await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: combat.id });
  const effets = await effetsDuCombat(supabase, { campaignId: p.campaignId, combatId: combat.id, participants: lignes, pcEntityIds: pcIds, callerIsGm: false });
  // Son personnage : lu seulement quand une zone laisse s'en libérer, qu'un mur peut être le sien (V4-143), une lanterne sourde (V4-187),
  // ou qu'une créature est en feu, qu'un piège refermé se retend, qu'un objet posé se ramasse (V4-132).
  const mine = effets.some((e) => e.zone?.hits?.some((h) => h.escape) || e.zone?.wall || e.faisceau || e.zone?.sprung || estObjetPose(e) || estEnFeu(e) || (e.ruleKey !== undefined && SORTS_A_COUVRIR.has(e.ruleKey)) || estLumiereDeSort(e) || e.zone?.camouflaged !== undefined) ? await getClaimedCharacterEntityId(supabase, { campaignId: p.campaignId, userId: p.userId }) : null;
  const miennes = mine ? lignes.filter((l) => l.entity_id === mine) : [];
  // V4-195 (Croissance d'épines), règle 5 : un sol piégé que son personnage n'a pas reconnu ne part pas.
  const cachees = zonesCacheesA(effets, lignes, pcIds, miennes);
  return { ok: true, zones: zonesDuPlan(effets, lignes, pcIds, visibles, false, (e) => mine !== null && e.bearer === mine).filter((z) => !cachees.has(z.id)), liberations: liberationsDesLignes(effets, lignes, pcIds, miennes), extinctions: extinctionsDesLignes(effets, pcIds, miennes), retensions: retensionsDesLignes(effets, lignes, pcIds, miennes), ramassages: ramassagesDesLignes(effets, lignes, pcIds, miennes), conduites: [], reveils: reveilsDesLignes(effets, lignes, pcIds, miennes), incendies: incendiesDesLignes(effets, lignes, pcIds, miennes), couvertures: couverturesDesLignes(effets, lignes, pcIds, miennes) };
}
