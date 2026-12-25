import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { getParticipantCharacteristics, type ParticipantCharacteristics } from "@/src/server/services/combats";
import { readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import type { Locale } from "@/src/i18n/request";
import { avecLEngagement, compagnonALaTable, estUnFamilier, familierDuPacte, type FamilierDuPacte } from "@/src/server/services/familierALaTable";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.1-184 (ADR 0078) — ce qu'une joueuse lit de la créature qu'elle pilote
 * (son bloc de stats, ses actions), pour la faire agir. Seulement la sienne :
 * `controlled_by` est relu par la lecture signée du moteur, jamais pris au
 * client. `null` : pas une créature qu'elle pilote dans ce combat.
 *
 * Coût (QUOTAS) : une lecture signée du combat, la campagne et la fiche de
 * règle de la créature ; à la demande (la joueuse déplie sa créature).
 */
export async function getControlledCreatureCharacteristics(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; participantId: string; userId: string; locale: Locale },
): Promise<(ParticipantCharacteristics & { familier?: FamilierDuPacte }) | null> {
  const rows = await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: params.combatId });
  const ligne = rows.find((r) => r.id === params.participantId);
  if (!ligne || ligne.controlled_by !== params.userId || ligne.source_kind !== "statblock") return null;
  const caracteristiques = await getParticipantCharacteristics(supabase, { participant: ligne, campaignId: params.campaignId, locale: params.locale });
  // V4-138 (esquisse 1A) : un familier dit ce que le pacte de son maître lui permet (la carte grise ou offre ses attaques).
  const familier = estUnFamilier(ligne) ? await familierDuPacte(supabase, { familier: ligne, participants: rows, campaignId: params.campaignId, locale: params.locale }) : null;
  if (!familier) {
    // V4-197 (Compagnon primitif) : la bête d'un rôdeur offre les mêmes pastilles (attaque cédée ou action Bonus, force au choix).
    const compagnon = ligne.summoned_by ? await compagnonALaTable(supabase, { ligne, participants: rows, campaignId: params.campaignId, locale: params.locale }) : null;
    return compagnon ? { ...caracteristiques, familier: { maitre: compagnon.maitre.label, pacte: true, engagement: true, compagnon: { force: compagnon.force, ...(compagnon.commune ? { commune: { maitreId: compagnon.maitre.id } } : {}) } } } : caracteristiques;
  }
  // L'Engagement du maître des chaînes : le vol ou la nage de 12 m se lit sur son bloc de stats.
  const avecVitesse = await avecLEngagement(supabase, { caracteristiques, ligne, participants: rows, campaignId: params.campaignId, locale: params.locale, engagement: familier.engagement });
  return { ...avecVitesse, familier };
}
