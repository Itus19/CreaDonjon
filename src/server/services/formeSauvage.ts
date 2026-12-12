import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { zActionsBlockData, zStatBlockBlockData, type ActionEntry, type StatBlockBlockData } from "@/src/core/schemas/rule-blocks";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { modificateursDeForme } from "@/src/core/rules/druide";
import type { ActiveEffect } from "@/src/core/rules/sheet";
import { getRuleEntryForWorld } from "@/src/server/services/rules";

type TypedClient = SupabaseClient<Database>;

/** V4-157 (ADR 0164) : la forme que porte un personnage, lue sur sa fiche de bête. */
export interface FormePortee {
  /** La clé de la fiche de bête (`wolf`). */
  key: string;
  name: string;
  /** L'effet qui la donne (une ligne `entity_active_effects`). */
  effectInstanceId: string;
  stat: StatBlockBlockData;
  actions: ActionEntry[];
}

/**
 * La forme portée (Forme sauvage), si un effet actif en donne une : sa fiche
 * de bête est lue une fois (fiche, actions). Sans forme, aucune lecture.
 * Coût (QUOTAS) : la lecture d'une fiche de règle, seulement sous forme.
 */
export async function lireFormePortee(supabase: TypedClient, worldId: string, effects: readonly ActiveDurableEffect[], locale: Locale): Promise<FormePortee | null> {
  const effet = [...effects].reverse().find((e) => e.form);
  if (!effet?.form) return null;
  const fiche = await getRuleEntryForWorld(supabase, worldId, effet.form, locale);
  const stat = zStatBlockBlockData.safeParse(fiche?.blocks.find((b) => b.blockType === "stat_block")?.data);
  if (!fiche || !stat.success) {
    console.error("Forme sauvage : fiche de bête introuvable ou mal formée, profil non posé", { form: effet.form });
    return null;
  }
  const actions = zActionsBlockData.safeParse(fiche.blocks.find((b) => b.blockType === "actions")?.data);
  return { key: effet.form, name: fiche.name, effectInstanceId: effet.instanceId, stat: stat.data, actions: actions.success ? actions.data.actions : [] };
}

/** Le profil de la bête, en effet actif de la fiche (couche 7). */
export function effetDuProfil(forme: FormePortee): ActiveEffect {
  const label = `Forme sauvage (${forme.name})`;
  return { key: `${forme.effectInstanceId}:profil`, label, modifiers: modificateursDeForme(forme.stat, { source: `effect:${forme.effectInstanceId}`, label }) };
}
