import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { reactionLibreCeRound } from "@/src/core/rules/opportunite";
import { zTurnUsage } from "@/src/core/rules/rollWindow";
import {
  APPEL_DE_FAMILIER,
  ENGAGEMENT_DU_MAITRE,
  PACTE_DE_LA_CHAINE,
  paiementDuFamilier,
  refusDuFamilier,
  type PaiementDuFamilier,
  type TypeInvesti,
} from "@/src/core/rules/pacteDeLaChaine";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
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
 * V4-138 — le type investi demandé pour les dégâts du familier, s'il est
 * permis : le maître a l'Engagement du maître des chaînes. `null` sinon.
 * Coût : la fiche du maître, seulement quand un type est demandé.
 */
export async function typeInvestiPermis(
  supabase: TypedClient,
  p: { campaignId: string; familier: CombatParticipantRow; participants: readonly CombatParticipantRow[]; type: TypeInvesti; locale: Locale },
): Promise<TypeInvesti | null> {
  const maitre = p.participants.find((l) => l.id === p.familier.summoned_by);
  if (!maitre?.entity_id) return null;
  const ctx = await resolveCharacterActionContext(supabase, maitre.entity_id, p.campaignId, p.locale);
  return ctx?.sheet.features.some((f) => f.key === ENGAGEMENT_DU_MAITRE) ? p.type : null;
}
