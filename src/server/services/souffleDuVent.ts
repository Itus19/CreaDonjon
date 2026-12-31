import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { dansLaZone, flammesSoufflees, gazDisperses, type ZonePosee } from "@/src/core/rules/zones";
import { effectFromRow } from "@/src/core/rules/durableEffects";
import { flammesNuesPortees, lireMarqueDeLumiere, lumiereDeLObjet, sansFlammeNue } from "@/src/core/rules/lumieres";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { posOf } from "@/src/server/services/zonesLecture";
import type { SceneState } from "@/src/core/rules/scene";
import type { SpacePlan } from "@/src/core/worldgen/spacePlan";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";
import { deleteFeatureEffect } from "@/src/server/repos/activeEffects";
import { updateCombatParticipant } from "@/src/server/repos/combats";
import { ajouterRetouchesAuPlan } from "@/src/server/services/retouchesDuPlan";
import { endFormsAndSummons } from "@/src/server/services/combatForms";
import { applySignedEngineChange } from "@/src/server/services/engineSigning";
import type { ScèneDesZones } from "@/src/server/services/zonesLecture";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-187 — ce que souffle un vent fort (Bourrasque) : les gaz qu'il touche, et
 * les flammes nues du plan de la pièce (chandelles, chandeliers). Fichier
 * feuille : le pas du personnage (`scenePlan`), le pas posé à la table
 * (`combatPositions`) et la direction du vent (`dirigerLeVent`) l'appellent.
 */

/**
 * V4-187 — un vent qui disperse les gaz (Bourrasque) : chaque gaz qu'il touche
 * prend fin (« la bourrasque disperse les gaz et vapeurs »), son objet de sort
 * quitte le plan. Rend les phrases du journal.
 */
export async function disperserLesGaz(
  supabase: TypedClient,
  p: { campaignId: string; combat: CombatRow; lignes: readonly CombatParticipantRow[]; scene: ScèneDesZones; vent: ZonePosee; callerIsGm: boolean },
): Promise<string[]> {
  const phrases: string[] = [];
  for (const gaz of gazDisperses(p.scene.zones, p.vent)) {
    if (p.callerIsGm) await deleteFeatureEffect(supabase, gaz.instanceId);
    else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "effect_remove", id: gaz.instanceId }] });
    const lanceur = p.scene.ligneDe(gaz.source) ?? p.scene.ligneDe(gaz.bearer);
    if (lanceur && gaz.ruleKey) await endFormsAndSummons(supabase, { campaignId: p.campaignId, combatId: p.combat.id, bearerParticipantId: lanceur.id, sourceRuleKey: gaz.ruleKey, callerIsGm: p.callerIsGm });
    phrases.push(`${p.vent.label} disperse ${gaz.label}`);
  }
  return phrases;
}

/**
 * V4-187 — en solo, le vent éteint les flammes nues qu'il touche sur le plan
 * de la pièce : une retouche `snuff` par flamme, la lumière du plan les perd
 * dès la lecture suivante. Rend les phrases du tour.
 *
 * Coût (QUOTAS) : rien sans flamme nue dans la ligne ; sinon le bloc « Plans
 * des pièces » relu et une écriture.
 */
export async function eteindreLesFlammes(
  supabase: TypedClient,
  p: { locationId: string; spaceKey: string; plan: SpacePlan; vent: ZonePosee; callerId: string; scene: Pick<SceneState, "locationId" | "batiment"> },
): Promise<string[]> {
  const flammes = flammesSoufflees(p.plan.furniture, p.vent);
  if (flammes.length === 0) return [];
  const r = await ajouterRetouchesAuPlan(supabase, { locationId: p.locationId, spaceKey: p.spaceKey, edits: flammes.map((f) => ({ kind: "snuff" as const, id: f.id })), callerId: p.callerId, changeSource: "user", scene: p.scene });
  if (!r.ok) {
    console.error("V4-187 : les flammes soufflées n'ont pas pu être notées au plan", p.locationId, r.reason);
    return [`${p.vent.label} souffle ${flammes.map((f) => f.landmark).join(", ")} ; le plan n'a pas pu le noter.`];
  }
  const noms = flammes.map((f) => f.landmark);
  const liste = noms.length === 1 ? noms[0]! : `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]!}`;
  return [`${p.vent.label} éteint ${liste}`];
}

/**
 * V4-187 — le vent éteint aussi les flammes nues que portent les créatures
 * dans sa ligne (une torche, une bougie, une lampe allumées ; pas une
 * lanterne). Table et solo. Rend les phrases du journal.
 *
 * Coût (QUOTAS) : rien sans créature de fiche dans la ligne ; sinon une
 * lecture de leurs effets, et une écriture par flamme éteinte.
 */
export async function eteindreLesFlammesPortees(
  supabase: TypedClient,
  p: { campaignId: string; lignes: readonly CombatParticipantRow[]; vent: ZonePosee; callerIsGm: boolean },
): Promise<string[]> {
  const touchees = p.lignes.filter((l) => {
    const pos = posOf(l);
    return pos !== null && dansLaZone(p.vent, pos);
  });
  const phrases: string[] = [];
  // La torche d'une créature sans fiche : une marque `lumiere:` sur sa ligne de combat.
  for (const l of touchees) {
    const etats = Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : [];
    const garde = sansFlammeNue(etats);
    if (!garde) continue;
    const soufflee = etats.map((c) => lireMarqueDeLumiere(c)).find((m) => m?.lumiere.flammeNue);
    if (p.callerIsGm) await updateCombatParticipant(supabase, l.id, { conditions: garde });
    else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "participant", id: l.id, conditions: garde }] });
    phrases.push(`${p.vent.label} éteint ${soufflee?.lumiere.defini ?? "la flamme"} de ${l.label}`);
  }
  const dedans = touchees.filter((l) => l.entity_id !== null);
  if (dedans.length === 0) return phrases;
  const rows = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: dedans.flatMap((l) => (l.entity_id ? [l.entity_id] : [])), participantIds: [] });
  for (const row of rows) {
    const qui = dedans.find((l) => l.entity_id === row.entity_id);
    const e = qui?.entity_id ? effectFromRow(row, qui.entity_id) : null;
    if (!qui || !e || flammesNuesPortees([e]).length === 0) continue;
    if (p.callerIsGm) await deleteFeatureEffect(supabase, e.instanceId);
    else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "effect_remove", id: e.instanceId }] });
    phrases.push(`${p.vent.label} éteint ${lumiereDeLObjet(e.ruleKey)?.defini ?? e.label.toLowerCase()} de ${qui.label}`);
  }
  return phrases;
}
