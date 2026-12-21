import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { evaluate } from "@/src/core/formula";
import { abilityModifier } from "@/src/core/rules/combat";
import { ABILITY_LABELS, type Ability } from "@/src/core/rules/abilities";
import { requirementMet } from "@/src/core/rules/activation";
import { clesDesAptitudes } from "@/src/core/rules/sheet";
import { declencheurRepond } from "@/src/core/rules/reactionsAuxEvenements";
import { opDAttirer, phraseDesBranches, sauvegardeReussie, type OpAttirer } from "@/src/core/rules/branchesDeLArbre";
import { lancerUnDeDeBonus } from "@/src/core/dice/roll";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import type { Activation } from "@/src/core/schemas/rule-blocks/playable";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { actorNumbersFor } from "@/src/server/services/actorNumbers";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { targetSaveBonus } from "@/src/server/services/participantSave";
import { serverRng } from "@/src/server/services/rng";

type TypedClient = SupabaseClient<Database>;

/** V4-197 (Branches de l'arbre) — la réaction de la fiche qui attire une créature au début de son tour. */
export interface Branche {
  regle: string;
  activation: Activation;
  op: OpAttirer;
  label: string;
}

/**
 * La réaction `pull_near` de la fiche qui répond à cette créature (sa relation, sa distance ; `null` : sans plan, la
 * portée ne filtre pas), permise par ses `requires` (la Rage active). Aucune lecture : la fiche est déjà là.
 */
export function brancheDeLaFiche(ctx: Pick<CharacterActionContext, "sheet" | "activeEffects" | "entityId">, evenement: { relation: "ally" | "enemy"; distanceM: number | null }, locale: Locale = "fr"): Branche | null {
  for (const f of ctx.sheet.features ?? []) {
    for (const a of f.activation?.activations ?? []) {
      const op = opDAttirer(a);
      if (!op || a.trigger?.on !== "event" || a.cost.action !== "reaction") continue;
      if (!declencheurRepond(a.trigger, { event: "turn_started", relation: evenement.relation, distanceM: evenement.distanceM })) continue;
      const soi = { conditions: [] as string[], features: clesDesAptitudes(ctx.sheet.features), numbers: {}, marks: ctx.activeEffects.map((e) => ({ effect: e.effectId, source: e.source })) };
      if (a.requires && !requirementMet(a, { actors: { [ctx.entityId]: soi } }, ctx.entityId, serverRng)) continue;
      return { regle: f.key, activation: a, op, label: a.label[locale] ?? a.label.fr ?? a.id };
    }
  }
  return null;
}

/**
 * La sauvegarde de la créature attirée, lancée par le serveur (règle 8) contre le DD de la fiche du barbare
 * (8 + Force + maîtrise, dans ses nombres) : le bonus de sa fiche du wiki (un PNJ du solo), sinon de son bloc de
 * règle ou de sa fiche de PJ (`targetSaveBonus`, ses dés de Bénédiction et son avantage en situation compris).
 * Coût : sa fiche du wiki (une lecture), sinon ce que lit `targetSaveBonus`.
 */
export async function sauvegardeContreLesBranches(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; branche: Branche; cible: CombatParticipantRow; isPc: boolean; campaignId: string; worldId: string; locale: Locale }
): Promise<{ d20: number; total: number; dd: number; reussi: boolean; phrase: (p: { reacteur: string; deplacee: boolean }) => string }> {
  const ability = p.branche.op.save.ability as Ability;
  const dd = Math.floor(evaluate(p.branche.op.save.dc, actorNumbersFor(p.ctx, p.branche.regle), serverRng, "roll").value);
  let bonus = 0;
  let avantage: "normal" | "advantage" | "disadvantage" = "normal";
  const [bloc] = !p.isPc && p.cible.entity_id && !p.cible.rule_key ? await listBlocksByTypeForEntities(supabase, [p.cible.entity_id], "statblock") : [];
  const fiche = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
  if (fiche?.success) bonus = fiche.data.saving_throws?.[ability] ?? abilityModifier(fiche.data.abilities[ability]);
  else {
    const lu = await targetSaveBonus(supabase, { target: p.cible, isPc: p.isPc, ability, campaignId: p.campaignId, worldId: p.worldId, locale: p.locale });
    bonus = lu.bonus + lu.situation.bonus + lu.dice.reduce((s, d) => s + lancerUnDeDeBonus(d, serverRng).total, 0);
    avantage = lu.situation.avantage === "advantage" || lu.situation.avantage === "disadvantage" ? lu.situation.avantage : "normal";
  }
  const a = 1 + serverRng.nextInt(20);
  const b = 1 + serverRng.nextInt(20);
  const d20 = avantage === "advantage" ? Math.max(a, b) : avantage === "disadvantage" ? Math.min(a, b) : a;
  const jet = { d20, total: d20 + bonus, dd };
  const vitesseZero = p.branche.op.speed_zero === true;
  return {
    ...jet,
    reussi: sauvegardeReussie(jet),
    phrase: (q) => phraseDesBranches({ nom: p.branche.label, reacteur: q.reacteur, cible: p.cible.label, caracteristique: ABILITY_LABELS[ability], jet, vitesseZero, deplacee: q.deplacee }),
  };
}
