import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { presentsIci } from "@/src/core/rules/scenePresence";
import type { SceneState } from "@/src/core/rules/scene";
import { spellSchoolFromRaw } from "@/src/core/rules/spellCast";
import type { MagicAura } from "@/src/core/rules/spellCastChoices";
import { zCustomTableBlockData, zSpellCastingBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { zInventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { listCombatParticipants, listCombatsForCampaign } from "@/src/server/repos/combats";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { resolveEntryBlocksInRulesetBatch } from "@/src/server/services/rules";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-213 — Détection de la magie : ce qui porte de la magie à portée du
 * personnage (« dans un rayon de 9 m »). Le sort est bloqué par les murs : la
 * pièce où il se tient borne la recherche (`presentsIci`), et les présents
 * « au loin » (plus de 9 m, ADR 0059 §5) n'en sont pas.
 *
 * Deux sources de magie, toutes deux connues du moteur :
 *  - un objet magique de l'inventaire d'un présent (ou du personnage), par sa
 *    fiche de règle (`entry_type = magic_item`) — un objet caché sous un
 *    vêtement rayonne aussi : l'aura se voit autour de celui qui le porte ;
 *  - un sort en cours sur un présent, un effet durable posé par une fiche de
 *    sort ; l'école se lit sur la fiche (`spell_casting`, ou les données brutes).
 *
 * Coût (docs/QUOTAS.md) : au lancer seulement — la scène, les inventaires des
 * présents (une requête), leurs noms (une), leurs effets (une, deux avec le
 * combat en cours), la résolution groupée des fiches citées (une chaîne).
 */
export async function aurasMagiquesAPortee(
  supabase: TypedClient,
  params: { campaignId: string; rulesetId: string; casterEntityId: string; casterName: string; /** La scène du tour en cours, pas encore écrite ; absente, celle de la base. */ scene?: SceneState | null }
): Promise<MagicAura[]> {
  const scene = params.scene !== undefined ? params.scene : await getSceneState(supabase, params.campaignId);
  const presents = scene ? presentsIci(scene).filter((p) => p.zone !== "far" && p.entityId !== params.casterEntityId).map((p) => p.entityId) : [];
  const ids = [params.casterEntityId, ...presents];
  const running = (await listCombatsForCampaign(supabase, params.campaignId)).find((c) => c.status === "running") ?? null;
  const lignes = running ? await listCombatParticipants(supabase, running.id) : [];
  const lignesIci = lignes.filter((l) => l.entity_id !== null && ids.includes(l.entity_id));
  const [inventaires, entites, effets] = await Promise.all([
    listBlocksByTypeForEntities(supabase, ids, "inventory"),
    listEntitiesByIds(supabase, presents),
    listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: ids, participantIds: lignesIci.map((l) => l.id) }),
  ]);
  const nom = new Map<string, string>([[params.casterEntityId, params.casterName], ...entites.map((e) => [e.id, e.name] as const)]);
  const entiteDeLaLigne = new Map(lignesIci.map((l) => [l.id, l.entity_id as string]));

  const objets: { porteur: string; cle: string }[] = [];
  for (const bloc of inventaires) {
    const inv = zInventoryBlockData.safeParse(bloc.data);
    if (!inv.success) continue;
    for (const item of inv.data.items) {
      if ("ref" in item && item.ref.kind === "rule" && item.qty > 0) objets.push({ porteur: bloc.entity_id, cle: item.ref.key });
    }
  }
  const sorts = effets.flatMap((e) => {
    const porteur = e.entity_id ?? (e.combat_participant_id ? entiteDeLaLigne.get(e.combat_participant_id) : undefined);
    return porteur && e.source_key ? [{ porteur, cle: e.source_key }] : [];
  });
  const fiches = await resolveEntryBlocksInRulesetBatch(supabase, params.rulesetId, [...objets.map((o) => o.cle), ...sorts.map((s) => s.cle)]);

  const auras: MagicAura[] = [];
  for (const o of objets) {
    if (fiches.get(o.cle)?.entryType === "magic_item") auras.push({ bearer: nom.get(o.porteur) ?? "quelqu'un", kind: "item" });
  }
  const vus = new Set<string>();
  for (const s of sorts) {
    const fiche = fiches.get(s.cle);
    if (fiche?.entryType !== "spell" || vus.has(`${s.porteur}:${s.cle}`)) continue;
    vus.add(`${s.porteur}:${s.cle}`);
    auras.push({ bearer: nom.get(s.porteur) ?? "quelqu'un", kind: "spell", ...ecoleDe(fiche.blocksByType) });
  }
  return auras;
}

function ecoleDe(blocs: ReadonlyMap<string, unknown>): { school?: string } {
  const brute = zCustomTableBlockData.safeParse(blocs.get("custom_table"));
  const lue = spellSchoolFromRaw(brute.success ? brute.data : undefined);
  if (lue) return { school: lue };
  const casting = zSpellCastingBlockData.safeParse(blocs.get("spell_casting"));
  return casting.success && casting.data.school !== "unknown" ? { school: casting.data.school.toLowerCase() } : {};
}

