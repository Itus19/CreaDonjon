import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { sceneCalendarDate, type SceneState } from "@/src/core/rules/scene";
import { graineCalculee, villeDeLaScene } from "@/src/core/rules/sceneLife";
import { esquissesIci, presentsIci } from "@/src/core/rules/scenePresence";
import { nommerLesVies, peserSurLesVies, rencontrer, type ActesDuTour } from "@/src/core/rules/viesDesGens";
import { ageFromCharacter } from "@/src/core/genealogy/lifeDates";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listRelationsOfTypesFromSources, listRelationsOfTypesToTargets } from "@/src/server/repos/relations";
import { BLOCS_DE_CONDITION, fichesDeCondition } from "@/src/server/services/conditionDesGens";
import { getCalendar } from "@/src/server/services/worlds";

type TypedClient = SupabaseClient<Database>;

/** Les liens qui font un proche. */
const PROCHES = ["married_to", "partner_of", "parent_of", "sibling_of"];

/**
 * V4-274 — à la fin du tour : ce que le personnage a fait pèse sur les vies
 * suivies, et les personnes qu'il rencontre pour la première fois y entrent.
 *
 * Coût (docs/QUOTAS.md) : rien au réglage `figees`. Sinon trois lectures (les
 * noms, les fiches, le calendrier) le tour où l'on croise quelqu'un de nouveau,
 * une seule fois par personne ; deux petites lectures quand quelqu'un est tué.
 * Aucune écriture : tout vit dans la scène.
 */
export async function suivreLesVies(supabase: TypedClient, p: { worldId: string; pcEntityId: string; scene: SceneState; actes: ActesDuTour; interlocuteur?: string | null }): Promise<SceneState> {
  if (!p.scene.vies || !villeDeLaScene(p.scene)) return p.scene;
  const ici = [...new Set(presentsIci(p.scene).map((x) => x.entityId))].filter((id) => id !== p.pcEntityId);
  const esquisses = esquissesIci(p.scene);
  const seule = ici.length + esquisses.length === 1 ? (ici[0] ?? esquisses[0]!.id) : null;
  // Une fiche encore sans nom (elle vient d'avoir sa page) se relit une fois, comme une nouvelle.
  const connus = new Set(p.scene.vies.gens.filter((v) => !v.sansNom).map((v) => v.id));
  const nouveaux = ici.filter((id) => !connus.has(id));
  // Une personne sans page n'entre que si on lui a parlé, vendu, donné ou pris quelque chose.
  const abordees = new Set([p.interlocuteur, ...p.actes.actes.map((a) => a.victimId), ...(p.actes.derobes ?? []).map((d) => d.id), ...(p.actes.trade ? [seule] : [])]);
  let scene = rencontrer(p.scene, esquisses.filter((s) => abordees.has(s.id) && graineCalculee(s.id) !== null).map((s) => ({ entityId: s.id, name: s.name, age: null, archetype: null, psyche: { poles: {}, valeurs: {}, lignes: [] } })));
  if (nouveaux.length > 0) {
    const [entites, blocs, calendrier] = await Promise.all([listEntitiesByIds(supabase, nouveaux), listBlocksByTypesForEntities(supabase, nouveaux, [...BLOCS_DE_CONDITION, "character"]), getCalendar(supabase, p.worldId)]);
    const jour = sceneCalendarDate(scene.time.day, calendrier);
    const ages = new Map(blocs.flatMap((b) => (b.block_type === "character" ? [[b.entity_id, ageFromCharacter(b.data, jour)] as const] : [])));
    const noms = new Map(entites.map((e) => [e.id, e.name]));
    scene = nommerLesVies(scene, noms);
    scene = rencontrer(scene, fichesDeCondition(nouveaux.filter((id) => noms.has(id)).map((entityId) => ({ entityId, age: ages.get(entityId) ?? null })), blocs, new Map()).map((f) => ({ ...f, name: noms.get(f.entityId)! })));
  }
  const tues = p.actes.actes.flatMap((a) => (a.kind === "meurtre" && a.victimId ? [a.victimId] : []));
  return peserSurLesVies(scene, { ...p.actes, seule }, tues.length > 0 ? await prochesDe(supabase, p.worldId, tues) : new Map());
}

async function prochesDe(supabase: TypedClient, worldId: string, ids: string[]): Promise<Map<string, string[]>> {
  const [de, vers] = await Promise.all([listRelationsOfTypesFromSources(supabase, { worldId, relationTypes: PROCHES, sourceIds: ids }), listRelationsOfTypesToTargets(supabase, { worldId, relationTypes: PROCHES, targetIds: ids })]);
  const out = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const r of de) out.get(r.source_entity_id)?.push(r.target_entity_id);
  for (const r of vers) out.get(r.target_entity_id)?.push(r.source_entity_id);
  return out;
}
