import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { consequenceVide, coupEnduit, enduire, exposerAuPoison, minuteDeJeu, poisonsDuSac, type Jets } from "@/src/core/rules/afflictions";
import { effectToRow } from "@/src/core/rules/durableEffects";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { deleteFeatureEffect, updateFeatureEffect } from "@/src/server/repos/activeEffects";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { recevoir } from "@/src/server/services/recueilDesFaits";
import { effetsDesPorteurs, jetsDuPorteur, jouerLaConsequence, porteursDeLaCampagne, type MoteurDesAfflictions } from "@/src/server/services/afflictionsEnBase";
import { armeDuPersonnage, resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { getCampaign } from "@/src/server/services/campaigns";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";
import { applyTrade } from "@/src/server/services/inventoryActions";
import { serverRng } from "@/src/server/services/rng";
import { targetSaveBonus } from "@/src/server/services/participantSave";
import { spendTurnBudgetFor } from "@/src/server/services/turnBudgetWrite";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-132 (ADR 0174) sur le modèle de V4-94 — le poison à la table, comme en
 * solo (`afflictionsSolo`) : on enduit une arme tenue d'une dose du sac (une
 * action Bonus en combat ; trois projectiles pour une arme à munitions), et
 * c'est le coup qui blesse avec elle (dégâts perforants ou tranchants) qui
 * expose la cible ; la dose part alors. Un seul modèle du poison, en solo
 * comme à la table. Le moteur des afflictions est passé par l'appelant
 * (`targetedRoll.ts` bâtit le sien sur place : pas de cycle, ADR 0054).
 */

export type EnduitResult = { ok: true; fait: string; over: boolean } | { ok: false; reason: "not_found" | "no_dose" | "no_weapon"; detail?: string };

/**
 * Enduire l'arme `armeId` de la dose `doseId`. Le personnage écrit sur sa
 * propre fiche (effet, sac) : la RLS `can_edit_entity` suffit, MJ ou joueuse.
 * Coût (docs/QUOTAS.md) : la fiche (contexte), la campagne et ses porteurs,
 * une écriture du compte du tour en combat, l'effet, le sac.
 */
export async function enduireALaTable(
  supabase: TypedClient,
  p: { entityId: string; campaignId: string; callerId: string; callerIsGm: boolean; locale: Locale; doseId: string; armeId: string; moteur: MoteurDesAfflictions },
): Promise<EnduitResult> {
  const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
  if (!ctx) return { ok: false, reason: "not_found" };
  const items = ctx.inventoryData?.items ?? [];
  const dose = poisonsDuSac(items).find((d) => d.item.id === p.doseId && d.poison.voie === "blessure");
  if (!dose) return { ok: false, reason: "no_dose" };
  const objet = items.find((i) => i.id === p.armeId);
  const arme = armeDuPersonnage(ctx, p.armeId);
  if (!objet?.equipped || "error" in arme) return { ok: false, reason: "no_weapon" };

  // En combat, l'action Bonus ; un état qui l'interdit (Neutralisé) n'enduit rien.
  const paye = await spendTurnBudgetFor(supabase, { campaignId: p.campaignId, actor: { entityId: p.entityId }, kind: "bonus", attacksPerAction: ctx.sheet.attacksPerAction, callerIsGm: p.callerIsGm, callerId: p.callerId });
  if (paye?.interdit) return { ok: true, fait: `${ctx.entityName} ne peut pas enduire son arme : ${paye.interdit}.`, over: paye.over === true };

  const scene = await getSceneState(supabase, p.campaignId);
  const { porteurs, combatId } = await porteursDeLaCampagne(supabase, p.campaignId);
  const pj = porteurs.find((x) => x.cle === p.entityId) ?? { cle: p.entityId, nom: ctx.entityName, entityId: p.entityId, participant: null, estPj: true };
  const munitions = arme.weapon.properties.includes("ammunition");
  const r = enduire(dose.poison, { porteur: pj.cle, source: pj.cle, qui: ctx.entityName, round: null, maintenant: scene ? minuteDeJeu(scene.time) : 0, itemId: p.armeId, munitions });
  if ("refus" in r) return { ok: false, reason: "no_dose", detail: r.refus };

  const system = await readCurrencySystemForEntity(supabase, { entityId: p.entityId, campaignId: p.campaignId });
  const retrait = await applyTrade(supabase, { entityId: p.entityId, trade: { give: [{ kind: "item", itemId: dose.item.id, qty: 1 }], receive: [] }, actorUserId: p.callerId, system });
  if ("error" in retrait) return { ok: false, reason: "no_dose", detail: String(retrait.error) };
  await jouerLaConsequence(supabase, { campaignId: p.campaignId, callerId: p.callerId, combatId, porteurs: [pj], consequence: { ...consequenceVide(), poser: [r.effet] }, avant: [], note: "Arme enduite", moteur: p.moteur });
  recevoir(r.types);
  return { ok: true, fait: `${r.fait}${paye ? " (action Bonus)" : ""}`, over: paye?.over === true };
}

/**
 * Le coup qui touche à la table avec une arme enduite : la dose part (l'effet
 * du personnage, sur sa fiche), et la cible est exposée. Le poison basique
 * n'est que des dégâts (1d4 de poison), rendus en effets que l'appelant
 * applique avec ceux du coup (écriture signée pour une joueuse). Un autre
 * poison (sauvegarde, états) se joue en entier quand le MJ frappe ; une
 * joueuse le laisse au MJ (« Gestes du MJ », Afflictions), qui le lit au
 * journal. Rien pour une arme qui n'est pas enduite (aucune lecture).
 */
export async function poisonAuCoupDeLaTable(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; callerIsGm: boolean; itemId: string; typeDeDegats: string | null; cible: CombatParticipantRow; cleCible: string; moteur: MoteurDesAfflictions },
): Promise<{ effects: ResolvedEffect[]; faits: string[] }> {
  const effets = p.ctx.activeEffects ?? [];
  if (!effets.some((e) => e.affliction?.famille === "enduit" && e.item === `item:${p.itemId}`)) return { effects: [], faits: [] };
  const coup = coupEnduit(effets, { porteur: p.ctx.entityId, itemId: p.itemId, touche: true, typesDeDegats: p.typeDeDegats ? [p.typeDeDegats.toLowerCase()] : [] });
  if (!coup.poison) return { effects: [], faits: [] };

  // La dose part : l'effet du personnage, sur sa propre fiche.
  for (const id of coup.consequence.retirer) await deleteFeatureEffect(supabase, id);
  for (const e of coup.consequence.remplacer) await updateFeatureEffect(supabase, e.instanceId, { payload: effectToRow(e, e.ruleKey ?? "affliction").payload as unknown as Json });

  if (coup.poison.basique) {
    // V4-132 (SRD 5.1) : la fiole de 2014 laisse une sauvegarde à la cible, lue sur sa ligne (dés du serveur, règle 8).
    const bonus = coup.poison.sauvegarde
      ? (await targetSaveBonus(supabase, { target: p.cible, isPc: !p.cleCible.startsWith("participant:"), ability: coup.poison.sauvegarde.caracteristique, campaignId: p.campaignId, worldId: p.ctx.worldId, locale: "fr" })).bonus
      : 0;
    const jets: Jets = {
      de: (faces) => serverRng.nextInt(faces) + 1,
      sauvegarde: () => serverRng.nextInt(20) + 1 + bonus,
    };
    const c = exposerAuPoison(coup.poison, { porteur: p.cleCible, source: p.ctx.entityId, qui: p.cible.label, round: null, maintenant: 0 }, jets);
    return { effects: c.degats.map((d) => ({ action: "deal_damage" as const, who: p.cleCible, amount: d.montant, damage_type: d.type })), faits: c.faits };
  }
  if (!p.callerIsGm) return { effects: [], faits: [`${p.cible.label} est exposé à ${coup.poison.nom.toLowerCase()} : au MJ de jouer l'exposition (Gestes du MJ).`] };

  const campagne = await getCampaign(supabase, p.campaignId);
  const { porteurs, combatId } = await porteursDeLaCampagne(supabase, p.campaignId);
  const cible = porteurs.find((x) => x.participant?.id === p.cible.id);
  if (!campagne || !cible) return { effects: [], faits: [`${p.cible.label} est exposé à ${coup.poison.nom.toLowerCase()}.`] };
  const scene = await getSceneState(supabase, p.campaignId);
  const jets = await jetsDuPorteur(supabase, { campaignId: p.campaignId, worldId: campagne.worldId, porteur: cible, moteur: p.moteur });
  const expo = exposerAuPoison(coup.poison, { porteur: cible.cle, source: p.ctx.entityId, qui: cible.nom, round: null, maintenant: scene ? minuteDeJeu(scene.time) : 0 }, jets);
  const avant = await effetsDesPorteurs(supabase, p.campaignId, [cible]);
  const faits = await jouerLaConsequence(supabase, { campaignId: p.campaignId, callerId: p.callerId, combatId, porteurs: [cible], consequence: { ...expo, retirer: [], remplacer: [] }, avant, note: `Poison : ${coup.poison.nom}`, moteur: p.moteur });
  return { effects: [], faits };
}
