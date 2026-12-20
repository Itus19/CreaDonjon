import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { estNeutralise } from "@/src/core/rules/roublard";
import { initiativeUtile } from "@/src/core/rules/reactionsAuxEvenements";
import { rechargeAtInitiative } from "@/src/core/rules/resourceRecharge";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { activateFeature } from "@/src/server/services/featureActivation";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { listCampaignCharacters, getClaimedCharacterEntityId } from "@/src/server/repos/campaigns";
import { getActiveCombatForCampaign, listCombatParticipants, listPlayerCombatViewRows, setOwnInitiative, updateCombatParticipant } from "@/src/server/repos/combats";
import { initiativeAvecBonus, lignesDuBonusDInitiative, optionsDeLaPhrase, optionsDInitiative, type LigneDInitiative, type OptionDInitiative } from "@/src/core/rules/bonusDInitiative";
import { evaluate } from "@/src/core/formula/evaluate";
import type { FormulaNode } from "@/src/core/formula/ast";
import { actorNumbersFor } from "@/src/server/services/actorNumbers";
import { serverRng } from "@/src/server/services/rng";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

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
  params: {
    entityId: string;
    campaignId: string;
    callerId: string;
    callerIsGm: boolean;
    locale: Locale;
    /** V4-197 (Embuscade) : les activations « sur choix » cochées avant le jet (`<règle>/<activation>`). */
    choisies?: readonly string[];
    /** V4-197 (solo) : la phrase du joueur, qui choisit les mêmes options par leur nom (« je tends une embuscade »). */
    phrase?: string;
  }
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
  const choisies = [...(params.choisies ?? []), ...optionsDeLaPhrase(params.phrase, optionsDInitiative(ctx.sheet.features, apres, ctx.sheet.resources))];
  for (const f of ctx.sheet.features) {
    for (const a of f.activation?.activations ?? []) {
      if (a.trigger?.on !== "event" || a.trigger.event !== "initiative") continue;
      // V4-197 (Embuscade, esquisse A) : sans `automatic`, seulement si la case est cochée (ou la phrase du solo le dit).
      if (a.trigger.automatic !== true && !choisies.includes(`${f.key}/${a.id}`)) continue;
      if (!initiativeUtile(a, used, ctx.sheet.resources)) continue;
      // V4-197 (Pirouettes coordonnées) : « si vous n'êtes pas Neutralisé ».
      if (a.initiative_bonus && estNeutralise(etat.conditions)) continue;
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
      // V4-197 (Pirouettes coordonnées) : le dé tiré s'ajoute à l'Initiative du personnage et des alliés proches.
      if (a.initiative_bonus) {
        faits.push(...(await partagerLeBonusDInitiative(supabase, { ctx, ruleKey: f.key, nom, bonus: a.initiative_bonus, campaignId: params.campaignId, callerId: params.callerId, callerIsGm: params.callerIsGm })));
        continue;
      }
      const regains = a.effects.flatMap((e) => (e.action === "restore_resource" ? [libelle(e.key)] : []));
      faits.push(`Initiative : ${nom}${regains.length > 0 ? ` rend ${regains.join(", ")}` : ""} à ${ctx.entityName}.`);
    }
  }
  return faits;
}

/**
 * V4-197 (Pirouettes coordonnées, `initiative_bonus`) — le dé tiré par le serveur (règle 8) s'ajoute à l'Initiative
 * du personnage et de ses alliés à portée dont le jet est fait. Le MJ (et la joueuse du solo) écrit chaque ligne ;
 * une joueuse de la table n'écrit que la sienne (`set_own_initiative`), le fait nomme les autres pour le MJ.
 *
 * Coût (QUOTAS) : le combat et ses lignes (deux lectures), une écriture par ligne servie.
 */
async function partagerLeBonusDInitiative(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; ruleKey: string; nom: string; bonus: { formula: FormulaNode; allies_within_m?: number }; campaignId: string; callerId: string; callerIsGm: boolean },
): Promise<string[]> {
  const combat = await getActiveCombatForCampaign(supabase, p.campaignId);
  if (!combat) return [];
  const de = Math.max(0, Math.floor(evaluate(p.bonus.formula, actorNumbersFor(p.ctx, p.ruleKey), serverRng, "roll").value));
  const pos = (x: number | null | undefined, y: number | null | undefined) => (x !== null && x !== undefined && y !== null && y !== undefined ? { x: Number(x), y: Number(y) } : null);
  type Ligne = LigneDInitiative & { label: string };
  let lignes: Ligne[];
  if (p.callerIsGm) {
    const pj = new Set((await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
    lignes = (await listCombatParticipants(supabase, combat.id)).map((l) => ({
      id: l.id,
      label: l.label,
      porteur: l.entity_id === p.ctx.entityId,
      allie: l.is_ally || (l.entity_id !== null && pj.has(l.entity_id)),
      initiative: l.initiative,
      pos: pos(l.pos_x, l.pos_y),
      etats: Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : [],
    }));
  } else {
    const vue = (await listPlayerCombatViewRows(supabase, combat.id)) ?? [];
    lignes = vue.map((l) => ({ id: l.id, label: l.label, porteur: l.entity_id === p.ctx.entityId && l.side === "ally", allie: l.side === "ally", initiative: l.initiative, pos: pos(l.pos_x, l.pos_y), etats: Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : [] }));
  }
  const servies = lignesDuBonusDInitiative(lignes, p.bonus.allies_within_m).flatMap((id) => lignes.filter((l) => l.id === id));
  if (servies.length === 0) return [];
  const ecrites: string[] = [];
  const auMj: string[] = [];
  for (const l of servies) {
    const valeur = initiativeAvecBonus(l.initiative ?? 0, de);
    if (p.callerIsGm) {
      await updateCombatParticipant(supabase, l.id, { initiative: valeur });
      ecrites.push(`${l.label} ${valeur}`);
    } else if (l.porteur && (await getClaimedCharacterEntityId(supabase, { campaignId: p.campaignId, userId: p.callerId })) === p.ctx.entityId && (await setOwnInitiative(supabase, l.id, valeur))) {
      ecrites.push(`${l.label} ${valeur}`);
    } else auMj.push(l.label);
  }
  return [
    `Initiative : ${p.nom} de ${p.ctx.entityName}, +${de}${ecrites.length > 0 ? ` (${ecrites.join(", ")})` : ""}.`,
    ...(auMj.length > 0 ? [`Le MJ ajoute ${de} à l'Initiative de ${auMj.join(", ")}.`] : []),
  ];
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

/**
 * V4-197 (Embuscade, esquisse A) — les cases à montrer avant le jet d'Initiative de ce personnage : ses activations
 * « sur choix » qu'il peut payer. Coût : la fiche et l'état de jeu (deux lectures), à l'ouverture de l'invitation.
 */
export async function optionsDInitiativeDuPersonnage(supabase: TypedClient, p: { entityId: string; campaignId: string; locale: Locale }): Promise<OptionDInitiative[]> {
  const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
  if (!ctx) return [];
  const etat = await getEntityRuntimeState(supabase, p.entityId, p.campaignId);
  return optionsDInitiative(ctx.sheet.features, etat.resources, ctx.sheet.resources);
}
