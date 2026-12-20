import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { loadMonsterBlocks } from "@/src/server/services/participantSave";
import { phraseDesDefenses, type DefensesDeCreature } from "@/src/core/rules/reveler";

/**
 * V4-197 (Observation de l'ennemi) — les défenses d'une créature visée, lues sur son profil : la fiche de règle d'une
 * créature du catalogue (`rule_key`), ou le bloc de stats de son entité. Une ligne sans l'un ni l'autre (un PJ, un
 * PNJ sans bloc) : `null`, la phrase le dit et le MJ répond. Coût : une lecture de la fiche ou du bloc, par cible.
 */
export async function phrasesDesDefensesRevelees(
  supabase: SupabaseClient<Database>,
  p: { cles: readonly string[]; participants: readonly CombatParticipantRow[]; worldId: string; locale: Locale; lanceur: string; regle: string },
): Promise<string[]> {
  const out: string[] = [];
  for (const cle of p.cles) {
    const ligne = cle.startsWith("participant:") ? p.participants.find((l) => `participant:${l.id}` === cle) : undefined;
    if (!ligne) continue;
    out.push(phraseDesDefenses(p.lanceur, p.regle, ligne.label ?? null, await defensesDeLaLigne(supabase, { ligne, worldId: p.worldId, locale: p.locale })));
  }
  return out;
}

async function defensesDeLaLigne(supabase: SupabaseClient<Database>, p: { ligne: CombatParticipantRow; worldId: string; locale: Locale }): Promise<DefensesDeCreature | null> {
  if (p.ligne.rule_key) {
    const stat = (await loadMonsterBlocks(supabase, { worldId: p.worldId, ruleKey: p.ligne.rule_key, locale: p.locale }))?.statBlock;
    if (stat) return { immunites: stat.damage_immunities ?? [], resistances: stat.damage_resistances ?? [], vulnerabilites: stat.damage_vulnerabilities ?? [], etats: stat.condition_immunities ?? [] };
  }
  if (!p.ligne.entity_id) return null;
  const [bloc] = await listBlocksByTypeForEntities(supabase, [p.ligne.entity_id], "statblock");
  const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
  if (!lu?.success) return null;
  const d = lu.data.defenses ?? {};
  return { immunites: d.damage_immunities ?? [], resistances: d.damage_resistances ?? [], vulnerabilites: d.damage_vulnerabilities ?? [], etats: d.condition_immunities ?? [] };
}
