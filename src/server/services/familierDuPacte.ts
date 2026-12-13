import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { SceneState } from "@/src/core/rules/scene";
import { DAMAGE_TYPE_LABELS_FR, npcAttacks, resoudreAttaquePnj, type NpcAttack } from "@/src/core/rules/npcRolls";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { reactionLibreCeRound } from "@/src/core/rules/opportunite";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import {
  attaqueDuFamilierDemandee,
  attaqueInvestie,
  ENGAGEMENT_DU_MAITRE,
  PACTE_DE_LA_CHAINE,
  paiementDuFamilier,
  perceptionDemandee,
  PERCEPTION_TRANSFEREE,
  refusDuFamilier,
} from "@/src/core/rules/pacteDeLaChaine";
import { activateFeature } from "@/src/server/services/featureActivation";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getCombatById, type CombatParticipantRow } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { serverRng } from "@/src/server/services/rng";
import { applyResolvedEffects, targetDamageDefenses } from "@/src/server/services/targetedRoll";
import { depenserGesteSolo, lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { depenserReaction, usageDe } from "@/src/server/services/reactionDuParticipant";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";

type TypedClient = SupabaseClient<Database>;

const sansAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** La cible nommée dans la phrase (un mot de son étiquette), sinon la cible du tour, sinon le seul adversaire debout. */
function cibleDeLaPhrase(texte: string, adversaires: readonly CombatParticipantRow[], derniere: string | undefined): CombatParticipantRow | null {
  const t = sansAccents(texte);
  const nommee = adversaires.find((l) => [l.label, ...l.label.split(/[\s'’\-,]+/).filter((m) => m.length >= 4)].some((n) => t.includes(sansAccents(n))));
  if (nommee) return nommee;
  const duTour = derniere ? adversaires.find((l) => `participant:${l.id}` === derniere) : undefined;
  if (duTour) return duTour;
  return adversaires.length === 1 ? adversaires[0]! : null;
}

/** L'attaque que le familier fait : la première de sa fiche qui porte des dégâts (corps à corps d'abord). */
function attaqueDuFamilier(attaques: readonly NpcAttack[]): NpcAttack | null {
  const utiles = attaques.filter((a) => a.damage.length > 0);
  return utiles.find((a) => a.melee) ?? utiles[0] ?? null;
}


/**
 * V4-138 — le Pacte de la chaîne en solo : « mon familier attaque le garde ».
 * L'occultiste cède une attaque de son action Attaque (le familier attaque
 * avec sa Réaction), ou, avec l'Engagement du maître des chaînes, ordonne
 * l'attaque par une action Bonus (dégâts radiants ou nécrotiques au choix,
 * DD de ses sorts). Le serveur lance (règle 8), le moteur applique.
 *
 * Coût (QUOTAS) : rien pour une autre phrase ; sinon le compte du tour, la
 * fiche allégée du familier, les défenses de la cible et l'écriture du coup.
 */
export async function familierDuPacteSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; locale: Locale; text: string; scene: SceneState | null },
): Promise<ActionCommuneJouee | null> {
  const familier = p.scene?.familiers?.[p.ctx.entityId];
  if (!familier || familier.absent || !p.scene?.activeCombatId) return null;
  if (!p.ctx.sheet.features.some((f) => f.key === PACTE_DE_LA_CHAINE)) return null;
  const lu = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
  if (!lu) return null;
  const ligneFamilier = lu.lignes.find((l) => l.entity_id === familier.entityId && (l.hp_current ?? 0) > 0);
  if (!ligneFamilier) return null;
  const demande = attaqueDuFamilierDemandee(p.text, [ligneFamilier.label, ...ligneFamilier.label.split(/\s+/)]);
  if (!demande) return null;

  const nom = p.ctx.entityName;
  const sansGeste = (fait: string): ActionCommuneJouee => ({ geste: { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu }, fait, aide: null });
  const combat = await getCombatById(supabase, lu.combatId);
  if (!combat) return null;
  const engagement = p.ctx.sheet.features.some((f) => f.key === ENGAGEMENT_DU_MAITRE);
  const paiement = paiementDuFamilier({
    pacte: true,
    engagement,
    demande: demande.paiement,
    attaqueLibre: lu.budget.attacks > 0 || lu.budget.action > 0 || lu.budget.extraNotMagic > 0,
    bonusLibre: lu.budget.bonus > 0,
    reactionDuFamilier: reactionLibreCeRound(usageDe(ligneFamilier), combat.round),
  });
  if (!paiement.ok) return sansGeste(refusDuFamilier(paiement.raison, nom, ligneFamilier.label));

  const adversaires = lu.lignes.filter((l) => l.is_ally !== lu.ligne.is_ally && (l.hp_current ?? 0) > 0);
  const cible = cibleDeLaPhrase(p.text, adversaires, lu.budget.derniereCible);
  if (!cible) return sansGeste(`${nom} doit dire quel adversaire ${ligneFamilier.label} doit attaquer.`);

  const [bloc] = await listBlocksByTypeForEntities(supabase, [familier.entityId], "statblock");
  const fiche = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
  const brute = fiche?.success ? attaqueDuFamilier(npcAttacks(fiche.data.actions)) : null;
  if (!brute) return sansGeste(`${ligneFamilier.label} n'a aucune attaque que le moteur sache jouer.`);
  const attaque = engagement ? attaqueInvestie(brute, { type: demande.type, dd: p.ctx.sheet.spellcasting?.saveDc ?? null }) : brute;

  // Le paiement d'abord : l'attaque cédée (ou l'action Bonus) sur le compte de l'occultiste, la Réaction du familier.
  const geste = await depenserGesteSolo(supabase, {
    campaignId: p.campaignId,
    entityId: p.ctx.entityId,
    cout: { kind: paiement.paiement === "bonus" ? "bonus" : "attack" },
    attacksPerAction: p.ctx.sheet.attacksPerAction,
    callerId: p.callerId,
  });
  if (!geste) return null;
  if (geste.interdit) return { geste, fait: `${nom} ne peut pas donner cet ordre : ${geste.interdit}.`, aide: null };
  if (paiement.paiement === "attaque") await depenserReaction(supabase, ligneFamilier, combat, p.callerId);

  const jet = resoudreAttaquePnj(attaque, cible.ac, serverRng);
  const comment = paiement.paiement === "bonus" ? "par l'action Bonus de son maître (Engagement du maître des chaînes)" : `avec sa Réaction, à la place d'une attaque de ${nom}`;
  const types = [...new Set(jet.parts.filter((x) => x.amount > 0).map((x) => DAMAGE_TYPE_LABELS_FR[x.type] ?? x.type))].join(" et ");
  const verdict = jet.touche === null ? "" : jet.touche ? ` contre CA ${cible.ac} : touché${jet.critique ? " (critique)" : ""}. Dégâts : ${jet.degats}${types ? ` ${types}` : ""}.` : ` contre CA ${cible.ac} : raté.`;
  const faits = [`${ligneFamilier.label} attaque ${cible.label} ${comment} : ${attaque.name}, ${jet.total} (dé : ${jet.naturel})${verdict}`];
  if (jet.touche) {
    const effets: ResolvedEffect[] = jet.parts
      .filter((x) => x.amount > 0)
      .map((x) => ({ action: "deal_damage", who: `participant:${cible.id}`, amount: x.amount, damage_type: x.type, ...(jet.critique ? { critical: true } : {}) }));
    const defenses = await targetDamageDefenses(supabase, { target: cible, isPc: false, campaignId: p.campaignId, worldId: p.ctx.worldId, locale: p.locale });
    if (effets.length > 0) {
      const { changes } = await applyResolvedEffects(supabase, {
        campaignId: p.campaignId,
        callerId: p.callerId,
        actor: null,
        scene: p.scene,
        spend: null,
        effects: effets,
        note: `Attaque de ${ligneFamilier.label} (Pacte de la chaîne)`,
        fromEventId: null,
        combatId: combat.id,
        participants: lu.lignes,
        defenses: { [`participant:${cible.id}`]: defenses },
      });
      faits.push(...changes);
    }
  }
  return { geste, fait: faits.join(" "), aide: null };
}

/**
 * V4-138 — la phrase fait-elle attaquer le familier, pendant un combat ? Alors
 * la route ne la classe pas en attaque du personnage : la boucle du tour la
 * joue (`familierDuPacteSolo`). Coût : la scène ; le combat seulement quand un
 * familier est présent et que la phrase le demande.
 */
export async function attaqueDuFamilierEnCombat(supabase: TypedClient, params: { campaignId: string; entityId: string; text: string }): Promise<boolean> {
  const scene = await getSceneState(supabase, params.campaignId);
  const familier = scene?.familiers?.[params.entityId];
  if (!familier || familier.absent || !scene?.activeCombatId) return false;
  if (attaqueDuFamilierDemandee(params.text, [familier.forme]) !== null) return true;
  const lu = await lireTourDuPj(supabase, params);
  const ligne = lu?.lignes.find((l) => l.entity_id === familier.entityId);
  return ligne ? attaqueDuFamilierDemandee(params.text, [ligne.label, ...ligne.label.split(/\s+/)]) !== null : false;
}


/**
 * V4-138 — la Perception transférée en solo : « je regarde par les yeux de
 * mon familier ». En combat, l'action Bonus de la fiche pose l'effet sur la
 * créature liée (le familier, ou un allié nommé) jusqu'à la fin du prochain
 * tour du personnage ; hors combat, le fait seul (le récit dit ce qu'elle perçoit).
 */
export async function perceptionTransfereeSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; locale: Locale; text: string; scene: SceneState | null },
): Promise<{ geste: ActionCommuneJouee["geste"] | null; fait: string } | null> {
  if (!perceptionDemandee(p.text) || !p.ctx.sheet.features?.some((f) => f.key === PERCEPTION_TRANSFEREE)) return null;
  const nom = p.ctx.entityName;
  const familier = p.scene?.familiers?.[p.ctx.entityId];
  if (!p.scene?.activeCombatId) {
    return { geste: null, fait: `${nom} touche ${familier && !familier.absent ? "son familier" : "une créature consentante"} et perçoit par ses sens (Perception transférée, jusqu'à la fin de son prochain tour), avec ses sens spéciaux.` };
  }
  const lu = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
  if (!lu) return null;
  const t = sansAccents(p.text);
  const allies = lu.lignes.filter((l) => l.id !== lu.ligne.id && l.is_ally === lu.ligne.is_ally && (l.hp_current ?? 0) > 0);
  const nommee = allies.find((l) => l.label.split(/[\s'’\-,]+/).some((m) => m.length >= 3 && t.includes(sansAccents(m))));
  const lie = nommee ?? (familier ? allies.find((l) => l.entity_id === familier.entityId) : undefined);
  if (!lie) return { geste: null, fait: `${nom} doit dire par les sens de quelle créature consentante il veut percevoir.` };
  const callerIsGm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
  const r = await activateFeature(supabase, {
    entityId: p.ctx.entityId,
    campaignId: p.campaignId,
    ruleKey: PERCEPTION_TRANSFEREE,
    activationId: "gaze-of-two-minds",
    variantId: null,
    targetParticipantIds: [lie.id],
    callerId: p.callerId,
    callerIsGm,
    locale: p.locale,
  });
  const apres = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
  const geste = apres ? { budget: apres.budget, over: false, neuf: !suiteDuTour(apres.budget, apres.stamp), lu: apres } : null;
  if (!r.ok) return { geste, fait: r.reason === "out_of_range" ? `${nom} doit toucher ${lie.label} : trop loin pour la Perception transférée.` : `La Perception transférée n'a pas pu être posée (${r.reason}).` };
  return { geste, fait: `${nom} touche ${lie.label} et perçoit par ses sens jusqu'à la fin de son prochain tour (Perception transférée, action Bonus), avec ses sens spéciaux ; ses sorts peuvent partir de l'espace de ${lie.label} à 18 m ou moins.` };
}
