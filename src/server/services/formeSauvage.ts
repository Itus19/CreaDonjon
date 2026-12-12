import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { zActionsBlockData, zStatBlockBlockData, type ActionEntry, type StatBlockBlockData } from "@/src/core/schemas/rule-blocks";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { armesDeLaForme, modificateursDeForme, type ArmeDeForme } from "@/src/core/rules/druide";
import type { ActiveEffect, Modifier } from "@/src/core/rules/sheet";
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
  /** Ses attaques, en armes de la fiche du druide (`armesDeLaForme`). */
  armes: ArmeDeForme[];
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
  const lues = actions.success ? actions.data.actions : [];
  return { key: effet.form, name: fiche.name, effectInstanceId: effet.instanceId, stat: stat.data, actions: lues, armes: armesDeLaForme(lues) };
}

/** Le profil de la bête, en effet actif de la fiche (couche 7). */
export function effetDuProfil(forme: FormePortee): ActiveEffect {
  const label = `Forme sauvage (${forme.name})`;
  // Les parts de dégâts en plus d'une attaque (le poison d'une morsure), dans leur type, avec cette attaque seulement.
  const enPlus: Modifier[] = forme.armes.flatMap((a) =>
    a.desEnPlus.length === 0
      ? []
      : [
          {
            target: "damage.weapon",
            op: "add" as const,
            source: `item:${a.id}`,
            label: `${a.label} (${forme.name})`,
            layer: 7 as const,
            when: { this_item: true },
            dice: a.desEnPlus.map((d) => ({ count: d.count, faces: d.faces, label: `${a.label} (${d.type})`, source: `item:${a.id}`, ...(d.type ? { damageType: d.type } : {}) })),
          },
        ],
  );
  return { key: `${forme.effectInstanceId}:profil`, label, modifiers: [...modificateursDeForme(forme.stat, { source: `effect:${forme.effectInstanceId}`, label }), ...enPlus] };
}
