import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { ABILITY_LABELS } from "@/src/core/rules/abilities";
import { auraDeDebutDeTour, creatureProfile, varianteDeLEtiquette } from "@/src/core/rules/convocation";
import { estNeutralise } from "@/src/core/rules/roublard";
import { sauvegardeSelonEtats } from "@/src/core/rules/etats";
import { issueAvecSituation } from "@/src/core/rules/situation";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import type { TurnActor } from "@/src/core/rules/turn";
import { lancerUnDeDeBonus } from "@/src/core/dice/roll";
import { zStatBlockBlockData } from "@/src/core/schemas/rule-blocks";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { actorNumbersFor } from "@/src/server/services/actorNumbers";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { lireFicheDeCreature } from "@/src/server/services/creaturesLegendaires";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import { targetSaveBonus } from "@/src/server/services/participantSave";
import { serverRng } from "@/src/server/services/rng";
import { getRuleEntryForWorld } from "@/src/server/services/rules";
import { applyResolvedEffects, targetDamageDefenses } from "@/src/server/services/targetedRoll";
import { etatsDeLaLigne } from "@/src/server/services/turnBudgetWrite";

type TypedClient = SupabaseClient<Database>;

function etatsDe(l: CombatParticipantRow): string[] {
  return Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : [];
}

/**
 * V4-197 (Convocation d'aberration, à la table) — l'aura de la forme d'une créature convoquée au début de son tour
 * (les murmures du flagelleur mental) : chaque créature autre que son maître, à sa portée sur le plan, fait sa
 * sauvegarde, lancée par le serveur (règle 8) comme le coup d'une zone, contre le DD des sorts du maître ; ratée,
 * les dégâts de l'aura. Sans plan, le moteur ne sait pas qui est si près : rien. Neutralisée, elle ne murmure pas.
 *
 * Coût (QUOTAS) : rien pour une ligne qui n'est pas convoquée ; sinon sa fiche, la fiche de son maître, puis par
 * créature prise une lecture de sauvegarde, et une écriture des dégâts pour toutes.
 */
export async function auraAuDebutDuTour(
  supabase: TypedClient,
  p: { row: CombatParticipantRow; participants: readonly CombatParticipantRow[]; campaignId: string; combatId: string; worldId: string; callerId: string; pcEntityIds: ReadonlySet<string>; locale: Locale },
): Promise<string[]> {
  const { row } = p;
  if (!row.summoned_by || !row.rule_key || row.pos_x === null || row.pos_y === null || (row.hp_current ?? 0) <= 0 || estNeutralise(etatsDe(row))) return [];
  const fiche = await lireFicheDeCreature(supabase, row, { worldId: p.worldId, locale: p.locale });
  const aura = fiche ? auraDeDebutDeTour(fiche.traits) : null;
  if (!aura) return [];
  const maitre = p.participants.find((l) => l.id === row.summoned_by);
  const ctx = maitre?.entity_id ? await resolveCharacterActionContext(supabase, maitre.entity_id, p.campaignId, p.locale) : null;
  const entree = await getRuleEntryForWorld(supabase, p.worldId, row.rule_key, p.locale);
  const stat = zStatBlockBlockData.safeParse(entree?.blocks.find((b) => b.blockType === "stat_block")?.data);
  if (!ctx || !stat.success) return [];
  const dc = creatureProfile(stat.data, actorNumbersFor(ctx, row.source_rule_key ?? ""), varianteDeLEtiquette(stat.data, row.label)).save_dc;
  if (dc === null) return [];
  const prises = p.participants.filter(
    (l) => l.id !== row.id && l.id !== maitre?.id && l.pos_x !== null && l.pos_y !== null && (l.hp_current ?? 1) > 0 && Math.hypot(l.pos_x - row.pos_x!, l.pos_y - row.pos_y!) <= aura.metres + 1e-9,
  );
  if (prises.length === 0) return [];
  const definitions = await definitionsDEtatsDeLaCampagne(supabase, p.campaignId);
  const phrases: string[] = [];
  const effets: ResolvedEffect[] = [];
  const defenses: Record<string, TurnActor["defenses"]> = {};
  for (const l of prises) {
    const estPj = l.entity_id !== null && p.pcEntityIds.has(l.entity_id);
    const lu = await targetSaveBonus(supabase, { target: l, isPc: estPj, ability: aura.ability, campaignId: p.campaignId, worldId: p.worldId, locale: p.locale, source: { etats: [] } });
    const issue = issueAvecSituation(sauvegardeSelonEtats(etatsDeLaLigne(l, undefined, definitions), aura.ability), lu.situation.avantage);
    const d1 = serverRng.nextInt(20) + 1;
    const d2 = issue === "advantage" || issue === "disadvantage" ? serverRng.nextInt(20) + 1 : d1;
    const de = issue === "advantage" ? Math.max(d1, d2) : issue === "disadvantage" ? Math.min(d1, d2) : d1;
    let ajout = 0;
    for (const d of lu.dice) ajout += lancerUnDeDeBonus(d, serverRng).total;
    const total = issue === "fail" ? 0 : de + lu.bonus + lu.situation.bonus + ajout;
    if (total >= dc) {
      phrases.push(`${l.label} résiste à ${aura.nom} de ${row.label} (JS de ${ABILITY_LABELS[aura.ability]} ${total} contre DD ${dc})`);
      continue;
    }
    let degats = 0;
    for (let i = 0; i < aura.count; i++) degats += serverRng.nextInt(aura.faces) + 1;
    const who = `participant:${l.id}`;
    effets.push({ action: "deal_damage", who, amount: degats, damage_type: aura.type });
    defenses[who] = await targetDamageDefenses(supabase, { target: l, isPc: estPj, campaignId: p.campaignId, worldId: p.worldId, locale: p.locale, typesSubis: [aura.type] });
    phrases.push(`${l.label} subit ${aura.nom} de ${row.label} (JS de ${ABILITY_LABELS[aura.ability]} ${issue === "fail" ? "raté d'office" : `${total} contre DD ${dc}`}) : ${degats} dégâts (${aura.type})`);
  }
  if (effets.length > 0) {
    await applyResolvedEffects(supabase, { campaignId: p.campaignId, callerId: p.callerId, actor: null, scene: null, spend: null, effects: effets, note: phrases.join(" ; "), fromEventId: null, combatId: p.combatId, participants: [...p.participants], defenses, gmJournal: true });
  }
  return phrases;
}
