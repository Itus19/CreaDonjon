import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { initiativeUtile } from "@/src/core/rules/reactionsAuxEvenements";
import { rechargeAtInitiative } from "@/src/core/rules/resourceRecharge";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { activateFeature } from "@/src/server/services/featureActivation";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-109 (brique A13) — ce qui se passe quand un personnage joue l'Initiative,
 * en solo comme à la table, d'office :
 *
 * 1. ses ressources `initiative` reviennent en entier (Faveur du destin) ;
 * 2. ses activations au déclencheur `initiative` se jouent si elles servent
 *    (`initiativeUtile`) : Rage persistante ne se dépense que si une Rage manque.
 *
 * Rend les faits, en clair, pour le fil ou le journal. Une fiche illisible ou
 * une activation refusée ne bloque jamais le jet d'Initiative : le refus est
 * consigné, jamais tu.
 *
 * Coût (docs/QUOTAS.md) : une lecture de la fiche et de l'état de jeu par
 * personnage et par combat ; une écriture seulement quand quelque chose revient.
 */
export async function jouerALInitiative(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string; callerId: string; callerIsGm: boolean; locale: Locale }
): Promise<string[]> {
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!ctx) return [];
  const faits: string[] = [];
  const etat = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  const libelle = (cle: string) => {
    const r = ctx.sheet.resources.find((x) => x.key === cle);
    return r ? (r.label[params.locale] ?? r.label.fr ?? cle) : cle;
  };

  const trackers = ctx.sheet.resources.map((r) => ({ id: r.key, recharge: r.recharge }));
  const apres = rechargeAtInitiative(trackers, etat.resources);
  const rendues = Object.keys(apres).filter((k) => apres[k] !== etat.resources[k]);
  if (rendues.length > 0) {
    await applyRuntimeStateChange(supabase, {
      entityId: params.entityId,
      campaignId: params.campaignId,
      patch: { resources: apres },
      note: `Initiative : ${rendues.map(libelle).join(", ")} rendu`,
      sessionId: await getOrOpenSessionForCampaign(supabase, params.campaignId),
      actor: "system",
      actorUserId: params.callerId,
    });
    faits.push(`Initiative : ${rendues.map(libelle).join(", ")} de ${ctx.entityName} ${rendues.length > 1 ? "reviennent" : "revient"}.`);
  }

  let used = apres;
  for (const f of ctx.sheet.features) {
    for (const a of f.activation?.activations ?? []) {
      if (a.trigger?.on !== "event" || a.trigger.event !== "initiative" || a.trigger.automatic !== true) continue;
      if (!initiativeUtile(a, used, ctx.sheet.resources)) continue;
      const r = await activateFeature(supabase, {
        entityId: params.entityId,
        campaignId: params.campaignId,
        ruleKey: f.key,
        activationId: a.id,
        variantId: null,
        targetParticipantIds: [],
        callerId: params.callerId,
        callerIsGm: params.callerIsGm,
        locale: params.locale,
        skipBudget: true,
      });
      const nom = a.label[params.locale] ?? a.label.fr ?? a.id;
      if (!r.ok) {
        faits.push(`Initiative : ${nom} n'a pas pu se jouer (${r.reason}).`);
        continue;
      }
      used = r.used;
      const regains = a.effects.flatMap((e) => (e.action === "restore_resource" ? [libelle(e.key)] : []));
      faits.push(`Initiative : ${nom}${regains.length > 0 ? ` rend ${regains.join(", ")}` : ""} à ${ctx.entityName}.`);
    }
  }
  return faits;
}

/** La table : « Lancer toutes les initiatives » — chaque personnage joueur du combat, une fois. Les monstres n'en ont pas. */
export async function jouerALInitiativePourLesPj(
  supabase: TypedClient,
  params: { campaignId: string; entityIds: readonly (string | null)[]; callerId: string; callerIsGm: boolean; locale: Locale }
): Promise<string[]> {
  const pj = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const faits: string[] = [];
  for (const entityId of new Set(params.entityIds)) {
    if (!entityId || !pj.has(entityId)) continue;
    faits.push(...(await jouerALInitiative(supabase, { ...params, entityId })));
  }
  return faits;
}
