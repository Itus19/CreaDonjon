import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { CONDUIT_DU_CLERC, EFFET_RENVOYEE, renvoiInterrompu } from "@/src/core/rules/clerc";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { expireFeatureEffects } from "@/src/server/services/effectExpiry";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-171 — le Renvoi des morts-vivants prend fin quand le clerc qui l'a lancé
 * est Neutralisé (ou sous un état qui l'implique), tombe à 0 PV ou meurt.
 * Même chemin que la fin de la Forme sauvage (`formeSauvageAuTour.ts`) :
 * vérifié à chaque bascule de tour (table) et après le tour des PNJ (solo).
 *
 * La source est une entité (un PJ, ou un PNJ qui a une fiche de personnage) :
 * sa ligne du combat dit ses PV et ses états quand elle les porte (un PNJ),
 * sinon son état de jeu (un PJ). Une créature du bestiaire n'a pas de Conduit
 * divin : aucune source `participant:` n'existe.
 *
 * Coût : les effets des participants du combat (une lecture) ; pour chaque
 * clerc qui a renvoyé quelque chose seulement, son état de jeu, puis
 * l'expiration (une écriture). Rend les phrases du journal.
 */
export async function renvoisInterrompus(
  supabase: TypedClient,
  p: { campaignId: string; lignes: readonly CombatParticipantRow[]; callerId: string; callerIsGm: boolean },
): Promise<string[]> {
  if (p.lignes.length === 0) return [];
  const rows = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: [], participantIds: p.lignes.map((l) => l.id) });
  const parSource = new Map<string, string[]>();
  for (const r of rows) {
    const payload = r.payload as { effectId?: unknown; source?: unknown } | null;
    if (r.source_key !== CONDUIT_DU_CLERC || payload?.effectId !== EFFET_RENVOYEE || typeof payload.source !== "string") continue;
    if (payload.source.startsWith("participant:")) continue;
    parSource.set(payload.source, [...(parSource.get(payload.source) ?? []), r.id]);
  }
  const phrases: string[] = [];
  for (const [source, instances] of parSource) {
    const ligne = p.lignes.find((l) => l.entity_id === source && l.hp_current !== null);
    const etat = ligne
      ? { conditions: Array.isArray(ligne.conditions) ? ligne.conditions.filter((c): c is string => typeof c === "string") : [], mort: (ligne.hp_current ?? 0) <= 0 }
      : await getEntityRuntimeState(supabase, source, p.campaignId).then((e) => ({ conditions: e.conditions, mort: e.hp.current <= 0 }));
    if (!renvoiInterrompu(etat)) continue;
    await expireFeatureEffects(supabase, {
      campaignId: p.campaignId,
      events: instances.map((id) => ({ kind: "dismissed" as const, by: source, effectInstanceId: id })),
      callerId: p.callerId,
      callerIsGm: p.callerIsGm,
    });
    phrases.push(`${p.lignes.find((l) => l.entity_id === source)?.label ?? "Le clerc"} ne tient plus son Renvoi : les morts-vivants renvoyés se ressaisissent.`);
  }
  return phrases;
}
