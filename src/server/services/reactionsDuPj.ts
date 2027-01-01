import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Activation } from "@/src/core/schemas/rule-blocks/playable";
import { reactionLibreCeRound } from "@/src/core/rules/opportunite";
import { turnUsageOf } from "@/src/core/rules/rollWindow";
import { declencheurRepond, type EvenementVu } from "@/src/core/rules/reactionsAuxEvenements";
import { slotLevelsAvailable, type SlotChoice } from "@/src/core/rules/spellCast";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";
import { lireEnPoints, pointsSansForcer } from "@/src/server/services/magieDuMonde";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { loadSpellActivations } from "@/src/server/services/spellActivations";

type TypedClient = SupabaseClient<Database>;

/** Une réaction à un événement que la fiche du personnage peut jouer maintenant. */
export interface ReactionOfferte {
  regle: string;
  label: string;
  activation: Activation;
  /** Un sort : le plus bas emplacement libre de son niveau ou plus ; absent quand il se paie en points (V5-50). */
  emplacement?: SlotChoice;
}

/**
 * V4-109 (A8) — les réactions de la fiche du personnage qui répondent à cet
 * événement et qu'il peut payer : sa réaction libre ce round, debout ; un sort
 * (Contresort) préparé avec un emplacement libre ; une aptitude (Représailles)
 * avec ses ressources. Les dés ne sont pas lancés ici : la carte du fil demande.
 * Coût : les activations des sorts connus (une lecture groupée) et l'état de jeu.
 */
export async function reactionsDuPj(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; combat: CombatRow; ligne: CombatParticipantRow; evenement: EvenementVu }
): Promise<ReactionOfferte[]> {
  if ((p.ligne.hp_current ?? 0) <= 0 || !reactionLibreCeRound(turnUsageOf(p.ligne.turn_usage), p.combat.round)) return [];
  const etat = await getEntityRuntimeState(supabase, p.ctx.entityId, p.campaignId);
  const out: ReactionOfferte[] = [];
  const repond = (a: Activation) => a.trigger?.on === "event" && a.cost.action === "reaction" && declencheurRepond(a.trigger, p.evenement);
  for (const f of p.ctx.sheet.features ?? []) {
    for (const a of f.activation?.activations ?? []) {
      if (!repond(a)) continue;
      const payable = a.cost.resources.every((c) => (etat.resources[c.key] ?? 0) + (c.amount.op === "num" ? c.amount.value : 1) <= (p.ctx.sheet.resources.find((r) => r.key === c.key)?.max ?? 0));
      if (payable) out.push({ regle: f.key, label: a.label.fr ?? a.id, activation: a });
    }
  }
  if (p.evenement.event === "spell_cast") {
    const sorts = await loadSpellActivations(supabase, p.ctx);
    for (const [cle, bloc] of Object.entries(sorts)) {
      for (const a of bloc.activations) {
        if (!repond(a) || !a.cost.slot) continue;
        const enPoints = await lireEnPoints(supabase, p.ctx, { campaignId: p.campaignId, cle });
        if (enPoints) {
          if (pointsSansForcer(enPoints.ctx, enPoints.prix, etat.resources)) out.push({ regle: cle, label: a.label.fr ?? a.id, activation: a });
          continue;
        }
        const [emplacement] = slotLevelsAvailable({
          spellLevel: a.cost.slot.level,
          slots: p.ctx.sheet.spellcasting?.slots ?? {},
          used: etat.spell_slots_used,
          pact: p.ctx.sheet.spellcasting?.pactSlots ?? null,
          pactUsed: etat.pact_slots_used,
        });
        if (emplacement) out.push({ regle: cle, label: a.label.fr ?? a.id, activation: a, emplacement });
      }
    }
  }
  return out;
}

