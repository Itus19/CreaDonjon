import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { reactionLibreCeRound } from "@/src/core/rules/opportunite";
import { zTurnUsage } from "@/src/core/rules/rollWindow";
import {
  APPEL_DE_FAMILIER,
  EFFET_PERCEPTION,
  ENGAGEMENT_DU_MAITRE,
  PERCEPTION_TRANSFEREE,
  PACTE_DE_LA_CHAINE,
  lancerDepuis,
  lancerDepuisDemande,
  vitesseInvestie,
  paiementDuFamilier,
  refusDuFamilier,
  type PaiementDuFamilier,
  type TypeInvesti,
} from "@/src/core/rules/pacteDeLaChaine";
import type { ParticipantCharacteristics } from "@/src/server/services/combats";
import { vitessesDe } from "@/src/core/rules/vitessesCreature";
import { getActiveCombatForCampaign, listCombatParticipants, type CombatParticipantRow } from "@/src/server/repos/combats";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { effetsDuCombat, porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { usageDe } from "@/src/server/services/reactionDuParticipant";
import { depenserReactionPour, spendTurnBudgetFor } from "@/src/server/services/turnBudgetWrite";

type TypedClient = SupabaseClient<Database>;

/*
 * V4-138 — l'attaque du familier à la table. À part de `familierDuPacte.ts`
 * (le solo), qui importe `targetedRoll` : ce fichier, lui, est importé par
 * `targetedRoll` (pas de cycle d'import).
 */
/** V4-138 — la ligne est-elle le familier convoqué par Appel de familier (V4-122) ? */
export function estUnFamilier(ligne: Pick<CombatParticipantRow, "source_rule_key" | "summoned_by">): boolean {
  return ligne.source_rule_key === APPEL_DE_FAMILIER && ligne.summoned_by !== null;
}

export type PaiementALaTable =
  | { ok: true; paiement: PaiementDuFamilier; /** Engagement : le type investi, s'il est choisi. */ type: TypeInvesti | null; fait: string }
  | { ok: false; raison: string; fait: string };

/**
 * V4-138 (esquisse 1A) — l'attaque du familier à la table : le maître (la
 * ligne qui l'a convoqué) a-t-il le Pacte de la chaîne, et que paie-t-il ?
 * Une attaque cédée de son action Attaque avec la Réaction du familier, ou
 * son action Bonus (Engagement). Les deux s'écrivent ici, avant le jet.
 *
 * Coût : la fiche du maître (une lecture), son compte de tour et la Réaction
 * du familier (deux écritures, signées pour une joueuse).
 */
export async function payerAttaqueDuFamilierALaTable(
  supabase: TypedClient,
  p: {
    campaignId: string;
    familier: CombatParticipantRow;
    participants: readonly CombatParticipantRow[];
    demande: { paiement?: PaiementDuFamilier; type?: TypeInvesti } | undefined;
    round: number;
    callerIsGm: boolean;
    callerId: string;
    locale: Locale;
  },
): Promise<PaiementALaTable> {
  const maitre = p.participants.find((l) => l.id === p.familier.summoned_by);
  const ctx = maitre?.entity_id ? await resolveCharacterActionContext(supabase, maitre.entity_id, p.campaignId, p.locale) : null;
  const nom = maitre?.label ?? "Son maître";
  const cles = new Set(ctx?.sheet.features.map((f) => f.key) ?? []);
  const engagement = cles.has(ENGAGEMENT_DU_MAITRE);
  const lu = ctx && maitre ? zTurnUsage.safeParse(maitre.turn_usage) : null;
  const budget = lu?.success && lu.data.budget ? lu.data.budget : null;
  const choix = paiementDuFamilier({
    pacte: cles.has(PACTE_DE_LA_CHAINE),
    engagement,
    demande: p.demande?.paiement ?? null,
    // Le compte exact se relit à la dépense : ici, seulement si une attaque ou l'action Bonus a des chances de rester.
    attaqueLibre: budget === null || budget.attacks > 0 || budget.action > 0 || budget.extraNotMagic > 0,
    bonusLibre: budget === null || budget.bonus > 0,
    reactionDuFamilier: reactionLibreCeRound(usageDe(p.familier), p.round),
  });
  if (!choix.ok) {
    return { ok: false, raison: choix.raison, fait: refusDuFamilier(choix.raison, nom, p.familier.label) };
  }
  const paye = await spendTurnBudgetFor(supabase, {
    campaignId: p.campaignId,
    actor: { entityId: ctx!.entityId },
    kind: choix.paiement === "bonus" ? "bonus" : "attack",
    attacksPerAction: ctx!.sheet.attacksPerAction,
    callerIsGm: p.callerIsGm,
    callerId: p.callerId,
  });
  if (!paye || paye.interdit || paye.over) {
    return { ok: false, raison: choix.paiement === "bonus" ? "sans_bonus" : "sans_attaque", fait: refusDuFamilier(choix.paiement === "bonus" ? "sans_bonus" : "sans_attaque", nom, p.familier.label) };
  }
  if (choix.paiement === "attaque") await depenserReactionPour(supabase, { campaignId: p.campaignId, participantId: p.familier.id, callerIsGm: p.callerIsGm });
  const fait =
    choix.paiement === "bonus"
      ? `${p.familier.label} attaque par l'action Bonus de ${nom} (Engagement du maître des chaînes).`
      : `${p.familier.label} attaque avec sa Réaction, à la place d'une attaque de ${nom} (Pacte de la chaîne).`;
  return { ok: true, paiement: choix.paiement, type: engagement ? (p.demande?.type ?? null) : null, fait };
}

/**
 * V4-138 — l'Engagement du maître des chaînes du familier, s'il est permis :
 * le type investi demandé, et le DD des sorts du maître que ses attaques
 * imposent. `null` : pas d'Engagement. Coût : la fiche du maître, une lecture
 * aux dégâts d'une attaque de familier.
 */
export async function engagementDuFamilier(
  supabase: TypedClient,
  p: { campaignId: string; familier: CombatParticipantRow; participants: readonly CombatParticipantRow[]; type: TypeInvesti | null; locale: Locale },
): Promise<{ type: TypeInvesti | null; dd: number | null; maitre: string } | null> {
  const maitre = p.participants.find((l) => l.id === p.familier.summoned_by);
  if (!maitre?.entity_id) return null;
  const ctx = await resolveCharacterActionContext(supabase, maitre.entity_id, p.campaignId, p.locale);
  if (!ctx?.sheet.features.some((f) => f.key === ENGAGEMENT_DU_MAITRE)) return null;
  return { type: p.type, dd: ctx.sheet.spellcasting?.saveDc ?? null, maitre: maitre.label };
}

/** V4-138 (esquisse 1A) : ce que la carte du familier piloté doit savoir du pacte de son maître. */
export interface FamilierDuPacte {
  maitre: string;
  /** Pacte de la chaîne : il peut attaquer en prenant une attaque de son maître (avec sa Réaction). */
  pacte: boolean;
  /** Engagement du maître des chaînes : aussi par l'action Bonus du maître, dégâts radiants ou nécrotiques au choix. */
  engagement: boolean;
}

/** Coût : la fiche du maître (une lecture), à l'ouverture de la carte. */
export async function familierDuPacte(
  supabase: TypedClient,
  p: { familier: CombatParticipantRow; participants: readonly CombatParticipantRow[]; campaignId: string; locale: Locale },
): Promise<FamilierDuPacte | null> {
  const maitre = p.participants.find((l) => l.id === p.familier.summoned_by);
  if (!maitre?.entity_id) return null;
  const ctx = await resolveCharacterActionContext(supabase, maitre.entity_id, p.campaignId, p.locale);
  const cles = new Set(ctx?.sheet.features.map((f) => f.key) ?? []);
  return { maitre: maitre.label, pacte: cles.has(PACTE_DE_LA_CHAINE), engagement: cles.has(ENGAGEMENT_DU_MAITRE) };
}

/**
 * V4-138 (esquisse 3A) — la créature que l'occultiste perçoit par ses sens
 * (Perception transférée) dans le combat en cours : le bandeau de son écran
 * et la pastille « Depuis » du lancer. `null` : aucun lien. Coût : le combat,
 * ses lignes et ses effets (lectures signées pour une joueuse), à la demande.
 */
export async function lienDePerception(
  supabase: TypedClient,
  p: { entityId: string; campaignId: string; callerIsGm: boolean },
): Promise<{ participantId: string; label: string } | null> {
  const combat = await getActiveCombatForCampaign(supabase, p.campaignId);
  if (!combat || combat.status !== "running") return null;
  const lignes = p.callerIsGm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: combat.id });
  const pcEntityIds = new Set((await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const effets = await effetsDuCombat(supabase, { campaignId: p.campaignId, combatId: combat.id, participants: lignes, pcEntityIds, callerIsGm: p.callerIsGm });
  const lien = effets.find((e) => e.ruleKey === PERCEPTION_TRANSFEREE && e.effectId === EFFET_PERCEPTION && e.source === p.entityId);
  const ligne = lien ? lignes.find((l) => porteurDeLaLigne(l, pcEntityIds) === lien.bearer) : undefined;
  return ligne ? { participantId: ligne.id, label: ligne.label } : null;
}

/**
 * V4-138 — en solo, le sort que la phrase lance depuis la créature liée par la
 * Perception transférée (« … depuis Grisaille », « par les yeux de… ») : la
 * créature d'où l'abri se mesure, et le fait du journal. `null` : la phrase ne
 * le demande pas, ou rien n'est lié. Le moteur seul lit le lien et la distance
 * (18 m). Coût : le combat, ses lignes et ses effets, seulement en combat.
 */
export async function origineDuSortSolo(
  supabase: TypedClient,
  p: { entityId: string; nom: string; campaignId: string; text: string },
): Promise<{ origine: string; fait: string } | { origine: null; fait: string } | null> {
  if (!/\b(?:depuis|yeux|sens|oreilles)\b/i.test(p.text)) return null;
  const combat = await getActiveCombatForCampaign(supabase, p.campaignId);
  if (!combat || combat.status !== "running") return null;
  const lignes = await listCombatParticipants(supabase, combat.id);
  const pcEntityIds = new Set((await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const effets = await effetsDuCombat(supabase, { campaignId: p.campaignId, combatId: combat.id, participants: lignes, pcEntityIds, callerIsGm: true });
  const lien = effets.find((e) => e.ruleKey === PERCEPTION_TRANSFEREE && e.effectId === EFFET_PERCEPTION && e.source === p.entityId);
  const lie = lien ? lignes.find((l) => porteurDeLaLigne(l, pcEntityIds) === lien.bearer) : undefined;
  if (!lie || !lancerDepuisDemande(p.text, lie.label)) return null;
  const moi = lignes.find((l) => l.entity_id === p.entityId);
  const distanceM = moi && lie.pos_x !== null && lie.pos_y !== null && moi.pos_x !== null && moi.pos_y !== null ? Math.hypot(Number(lie.pos_x) - Number(moi.pos_x), Number(lie.pos_y) - Number(moi.pos_y)) : null;
  const r = lancerDepuis({ effets, porteur: porteurDeLaLigne(lie, pcEntityIds), lanceur: p.entityId, distanceM });
  if (!r.ok) return { origine: null, fait: `${lie.label} est trop loin de ${p.nom} (plus de 18 m) : le sort part de ${p.nom}.` };
  if (!lie.entity_id) return { origine: null, fait: `${p.nom} perçoit par les sens de ${lie.label}, mais le sort part de ${p.nom}.` };
  return { origine: lie.entity_id, fait: `${p.nom} lance depuis l'espace de ${lie.label} (Perception transférée).` };
}

/**
 * V4-138 — l'Engagement du maître des chaînes donne au familier un vol ou une
 * nage de 12 m : son bloc de stats, tel qu'on le lit au combat, le porte. Sans
 * Engagement (ou pour une autre ligne), les caractéristiques restent telles
 * quelles. Coût : la fiche du maître, seulement pour un familier.
 */
export async function avecLEngagement(
  supabase: TypedClient,
  p: { caracteristiques: ParticipantCharacteristics; ligne: CombatParticipantRow; participants: readonly CombatParticipantRow[]; campaignId: string; locale: Locale; engagement?: boolean },
): Promise<ParticipantCharacteristics> {
  const c = p.caracteristiques;
  if (c.kind !== "monster" || !estUnFamilier(p.ligne)) return c;
  const engage = p.engagement ?? (await engagementDuFamilier(supabase, { campaignId: p.campaignId, familier: p.ligne, participants: p.participants, type: null, locale: p.locale })) !== null;
  if (!engage) return c;
  const vitesses = vitessesDe(c.statBlock.speed);
  const plus = vitesseInvestie(vitesses);
  return plus ? { ...c, statBlock: { ...c.statBlock, speed: { ...vitesses, [plus.mode]: { value: plus.metres, unit: "m" as const } } } } : c;
}
