import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { distance } from "@/src/core/rules/geometry";
import { incantationDuPnj } from "@/src/core/rules/npcSpells";
import { reactionLibreCeRound } from "@/src/core/rules/opportunite";
import { annulationParSauvegarde, CONTRESORT, distanceDeZone, pnjContreLeSort } from "@/src/core/rules/reactionsAuxEvenements";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getCombatById, listCombatParticipants, updateCombatParticipant } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { depenserReaction, peutReagir, usageDe } from "@/src/server/services/opportunite";
import { serverRng } from "@/src/server/services/rng";

type TypedClient = SupabaseClient<Database>;

export interface Contresort {
  /** Le sort se dissipe : aucun effet, l'action est perdue, l'emplacement n'est pas dépensé (règles 2024). */
  annule: boolean;
  faits: string[];
}

/**
 * V4-109 (brique A8) — le personnage lance un sort en combat : un ennemi qui
 * a Contresort dans son incantation le contre, s'il le peut (`pnjContreLeSort`,
 * la règle des PNJ décidée par le moteur). Le lanceur fait sa sauvegarde de
 * Constitution contre le DD de sorts du PNJ, d20 lancé par le serveur (règle 8).
 * Le PNJ dépense sa réaction (journalisée : « Annuler ce tour » la rend) et un
 * usage de Contresort (`resources_used`, clé `spell:counterspell`).
 *
 * Coût (docs/QUOTAS.md) : seulement en combat et pour un sort de niveau 1 ou
 * plus : le combat, ses lignes, la scène, les fiches allégées des ennemis.
 */
export async function contresortDesPnj(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; casterEntityId: string; casterName: string; spellLabel: string; niveauDuSort: number; composantes: readonly string[]; /** Lu seulement si un PNJ contre. */ bonusCon: () => number; callerId: string }
): Promise<Contresort> {
  const rien: Contresort = { annule: false, faits: [] };
  if (p.niveauDuSort < 1 || p.composantes.length === 0) return rien;
  const [combat, lignes, scene] = await Promise.all([getCombatById(supabase, p.combatId), listCombatParticipants(supabase, p.combatId), getSceneState(supabase, p.campaignId)]);
  const lanceur = lignes.find((l) => l.entity_id === p.casterEntityId);
  if (!combat || !lanceur) return rien;
  const ennemis = lignes.filter((l) => l.entity_id !== null && l.is_ally !== lanceur.is_ally);
  if (ennemis.length === 0) return rien;
  const fiches = new Map<string, ReturnType<typeof incantationDuPnj>>();
  for (const b of await listBlocksByTypeForEntities(supabase, ennemis.map((e) => e.entity_id!), "statblock")) {
    const lu = zStatblockBlockData.safeParse(b.data);
    if (lu.success) fiches.set(b.entity_id, incantationDuPnj(lu.data.actions));
  }
  const zones = new Map((scene?.present ?? []).map((x) => [x.entityId, x.zone]));
  for (const e of ennemis) {
    const incantation = fiches.get(e.entity_id!);
    const sort = incantation?.sorts.find((s) => s.key === CONTRESORT);
    if (!incantation || !sort || incantation.dd === null) continue;
    const utilises = typeof e.resources_used === "object" && e.resources_used !== null && !Array.isArray(e.resources_used) ? (e.resources_used as Record<string, number>) : {};
    const deja = utilises[`spell:${CONTRESORT}`] ?? 0;
    const surLePlan = e.pos_x !== null && e.pos_y !== null && lanceur.pos_x !== null && lanceur.pos_y !== null;
    const distanceM = surLePlan
      ? distance({ x: Number(e.pos_x), y: Number(e.pos_y) }, { x: Number(lanceur.pos_x), y: Number(lanceur.pos_y) })
      : distanceDeZone((zones.get(e.entity_id!) as "engaged" | "near" | "far" | undefined) ?? null);
    const contre = pnjContreLeSort({
      peutAgir: peutReagir(e, scene),
      reactionLibre: reactionLibreCeRound(usageDe(e), combat.round),
      usagesRestants: sort.usages === null ? null : sort.usages - deja,
      niveauDuSort: p.niveauDuSort,
      composantes: p.composantes,
      distanceM,
    });
    if (!contre) continue;

    await depenserReaction(supabase, e, combat, p.callerId);
    if (sort.usages !== null) await updateCombatParticipant(supabase, e.id, { resourcesUsed: { ...utilises, [`spell:${CONTRESORT}`]: deja + 1 } as unknown as Json });
    const d20 = serverRng.nextInt(20) + 1;
    const issue = annulationParSauvegarde({ op: "cancel", save: { ability: "con", dc: { op: "num", value: incantation.dd } } }, { dc: incantation.dd, d20, bonus: p.bonusCon() });
    const jet = issue.jet!;
    return {
      annule: issue.annule,
      faits: [
        `${e.label} lance Contresort contre ${p.spellLabel} de ${p.casterName} : sauvegarde de Constitution ${jet.total} (dé : ${d20}) contre DD ${jet.dd}, ` +
          (issue.annule ? "échec. Le sort se dissipe sans effet ; l'emplacement n'est pas dépensé." : "réussite. Le sort passe."),
      ],
    };
  }
  return rien;
}
