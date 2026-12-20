import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import { rollDice } from "@/src/core/dice/roll";
import type { Rng } from "@/src/core/dice/rng";
import { DES_DU_REVE, issueDeLaHantise } from "@/src/core/rules/declencheursDeMonstre";
import { effectFromRow, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { effetDeDrain } from "@/src/core/rules/drainDuMaximum";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";

type TypedClient = SupabaseClient<Database>;

/** Le sort qui fait échouer la Hantise (« The spell fails and is wasted if the target is under the effect of Protection from Evil and Good »). */
const PROTECTION_DU_MAL = "protection-from-evil-and-good";

export interface HantiseDeLaNuit {
  /** La scène, la guenaude marquée pour ce jour (une fois par jour). */
  scene: SceneState;
  /** Ce que le personnage a vu en rêve, dit au réveil. */
  phrase: string;
  /**
   * Ratée : pas de bénéfice du repos, et ces dégâts psychiques au réveil ; le maximum de PV baisse d'autant (« the
   * target's Hit Point maximum decreases by an amount equal to that damage »), jusqu'à un vrai repos long.
   */
  tourmente: { degats: number; drain: ActiveDurableEffect } | null;
}

/**
 * V4-184 — la Hantise cauchemardesque d'une guenaude nocturne qui a fui un combat contre le personnage : au repos long
 * qu'il prend, elle lance Rêve depuis le plan éthéré (une fois par jour). Protection contre le mal et le bien la fait
 * échouer ; sinon le personnage fait une sauvegarde de Sagesse contre le DD de ses sorts (dés du serveur, règle 8).
 *
 * Coût (docs/QUOTAS.md) : seulement quand une guenaude le hante, une lecture des effets du personnage.
 */
export async function hantiseDeLaNuit(
  supabase: TypedClient,
  p: { scene: SceneState; entityId: string; campaignId: string; jour: number; modSagesse: number; rng: Rng }
): Promise<HantiseDeLaNuit | null> {
  const hantes = p.scene.hantises?.[p.entityId] ?? [];
  const guenaude = hantes.find((h) => h.dernierJour !== p.jour);
  if (!guenaude) return null;
  const scene: SceneState = {
    ...p.scene,
    hantises: { ...p.scene.hantises, [p.entityId]: hantes.map((h) => (h === guenaude ? { ...h, dernierJour: p.jour } : h)) },
  };
  const lignes = (await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: [p.entityId], participantIds: [] })).filter((r) => r.entity_id === p.entityId);
  // La règle qui l'a posé (`source_key`), ou l'activation lue dans l'effet.
  const protege = lignes.some((r) => {
    const e = effectFromRow(r, p.entityId);
    return [r.source_key, e?.activationId, e?.effectId].some((k) => typeof k === "string" && k.includes(PROTECTION_DU_MAL));
  });
  const de = rollDice(1, 20, p.rng).total;
  const total = de + p.modSagesse;
  const degats = rollDice(DES_DU_REVE.count, DES_DU_REVE.faces, p.rng).total;
  const issue = issueDeLaHantise({ protege, total, dc: guenaude.dc, degats });
  const qui = guenaude.nom;
  if (issue.kind === "echoue") {
    return { scene, phrase: `Dans la nuit, un rêve sombre approche, puis se dissipe : la Protection contre le mal et le bien tient ${qui} hors de ton sommeil.`, tourmente: null };
  }
  if (issue.kind === "resiste") {
    return { scene, phrase: `Dans la nuit, ${qui} hante ton rêve (Hantise cauchemardesque) ; tu tiens bon (Sagesse ${total} contre DD ${guenaude.dc}) et dors malgré tout.`, tourmente: null };
  }
  return {
    scene,
    phrase: `Dans la nuit, ${qui} hante ton rêve (Hantise cauchemardesque) ; tu ne t'en défais pas (Sagesse ${total} contre DD ${guenaude.dc}). Tu te réveilles sans le bénéfice du repos et subis ${issue.degats} dégâts psychiques ; ton maximum de points de vie baisse d'autant jusqu'à ton prochain repos long.`,
    tourmente: { degats: issue.degats, drain: effetDeDrain({ cle: "nightmare-haunting", nom: "Hantise cauchemardesque", montant: issue.degats, porteur: p.entityId, sourceId: guenaude.entityId, round: null, source: guenaude.entityId }) },
  };
}
