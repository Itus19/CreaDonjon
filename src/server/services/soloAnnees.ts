import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { yearLength } from "@/src/core/calendar/sortKey";
import { ageFromCharacter, lifeDatesFromCharacter } from "@/src/core/genealogy/lifeDates";
import { faitsDeLAbsence, joursDAbsence, phraseDUneMortPendantLAbsence, sceneApresLAbsence, tirerLesMorts, type DureeDAbsence, type PersonneDuMonde } from "@/src/core/rules/annees";
import { sceneCalendarDate, type SceneState } from "@/src/core/rules/scene";
import { zGeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import { zTimelineBlockData } from "@/src/core/schemas/blocks/timeline";
import { WORLD_TIMELINE_KIND } from "@/src/core/timeline/worldTimeline";
import { regnesDeLaFrise, successionsApres, type Succession } from "@/src/core/worldgen/history/apres";
import { houseNameOfTitle } from "@/src/core/worldgen/history/timeline";
import { listBlocksByTypeForEntities, listBlocksByTypesForEntities, type BlockRow } from "@/src/server/repos/blocks";
import { listPcEntityIdsForWorld } from "@/src/server/repos/campaigns";
import { listEntitiesByKinds } from "@/src/server/repos/entities";
import { listRuntimeStatesForCampaign } from "@/src/server/repos/runtimeState";
import { zRuntimeState } from "@/src/core/schemas/runtimeState";
import { updateBlockContent } from "@/src/server/services/blocks";
import { ecrireSurLaPage } from "@/src/server/services/pageDuDefunt";
import { applyRuntimeStateChange } from "@/src/server/services/runtimeState";
import { readGameSeed } from "@/src/server/services/tableSettings";
import { getCalendar } from "@/src/server/services/worlds";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-158 (ADR 0135) — Laisser passer des années entre la mort et la
 * relève. Le moteur fait vivre le monde de CETTE partie (ADR 0126 : chaque
 * partie a le sien), à graine fixe :
 * 1. qui meurt pendant l'absence, d'après l'âge et l'espèce : son état de
 *    jeu dans la partie (trois échecs aux jets contre la mort), sa date de
 *    mort sur sa fiche quand le calendrier la donne, un paragraphe public sur
 *    sa page ;
 * 2. qui règne ensuite, pour un monde né d'une carte (frise et monde
 *    généré) : les avènements s'ajoutent à la frise, en entrées publiques ;
 * 3. la scène avance du nombre de jours, et garde les faits que l'ouverture
 *    racontera (la narration ne les invente pas, règle 8).
 * Les âges suivent d'eux-mêmes : ils se recalculent de la date (règle 16).
 * Les intrigues et les semaines des villes se rattrapent déjà à l'arrivée,
 * bornées à six mois. Les sentiments envers le défunt s'estompent au moment
 * de l'héritage (`axesHerites`, d'après `scene.absence.mois`).
 *
 * `epargnes` : les personnes qui ne meurent pas (l'héritier choisi).
 *
 * Coût (docs/QUOTAS.md) : une fois par mort, sur demande. Six lectures (les
 * fiches du monde, les PJ, leurs blocs, leurs états, la frise, le calendrier
 * et la graine), puis par personne morte une écriture d'état, une de fiche
 * et une de page (au plus quarante), et une écriture de frise.
 */
export async function laisserPasserLesAnnees(
  supabase: TypedClient,
  p: { campaignId: string; worldId: string; userId: string; defuntId: string; mois: DureeDAbsence; scene: SceneState; epargnes: readonly string[] }
): Promise<SceneState> {
  const [calendrier, graine, gens, pjs] = await Promise.all([
    getCalendar(supabase, p.worldId),
    readGameSeed(supabase, p.campaignId),
    listEntitiesByKinds(supabase, p.worldId, ["character", "npc"]),
    listPcEntityIdsForWorld(supabase, p.worldId),
  ]);
  const jours = joursDAbsence(p.mois, calendrier);
  const aujourdhui = sceneCalendarDate(p.scene.time.day, calendrier);
  const exclus = new Set([p.defuntId, ...pjs, ...p.epargnes]);
  const candidats = gens.filter((g) => !exclus.has(g.id)).map((g) => g.id);

  const [fiches, etats] = await Promise.all([
    listBlocksByTypeForEntities(supabase, candidats, "character"),
    listRuntimeStatesForCampaign(supabase, { campaignId: p.campaignId, entityIds: candidats }),
  ]);
  const ficheDe = new Map(fiches.map((b) => [b.entity_id, b]));
  const dejaMorts = new Set(etats.filter((e) => zRuntimeState.safeParse(e.state).data?.death_saves.fail === 3).map((e) => e.entity_id));
  const personnes: PersonneDuMonde[] = candidats
    .filter((id) => !dejaMorts.has(id) && !lifeDatesFromCharacter(ficheDe.get(id)?.data).death)
    .map((id) => {
      const data = ficheDe.get(id)?.data ?? null;
      const espece = (data as { species?: { kind?: string; key?: string } | null } | null)?.species;
      return { id, age: data ? ageFromCharacter(data, aujourdhui) : null, espece: espece?.kind === "rule" ? (espece.key ?? null) : null };
    });

  const morts = tirerLesMorts({ personnes, mois: p.mois, graine, depuisJour: p.scene.time.day });
  for (const mort of morts) {
    const jourDeLaMort = p.scene.time.day + Math.round((jours * mort.moisDeLaMort) / p.mois) - 1;
    const date = sceneCalendarDate(jourDeLaMort, calendrier);
    await applyRuntimeStateChange(supabase, { entityId: mort.id, campaignId: p.campaignId, patch: { death_saves: { success: 0, fail: 3 } }, note: "Décès pendant l'absence", actor: "system" });
    const fiche = ficheDe.get(mort.id);
    if (fiche && date) await dater(supabase, { fiche, date, userId: p.userId });
    await ecrireSurLaPage(supabase, { entityId: mort.id, userId: p.userId, texte: phraseDUneMortPendantLAbsence(date?.year ?? null) });
  }

  const successions = await fairePasserLesRegnes(supabase, { ...p, graine, jours, anneeDuJour: aujourdhui?.year ?? null, longueurAn: yearLength(calendrier) || 365 });
  return sceneApresLAbsence(p.scene, { mois: p.mois, jours, faits: faitsDeLAbsence({ mois: p.mois, successions, morts: morts.length }) });
}

/** La date de mort sur la fiche (bloc `character`) : c'est elle que lisent l'âge, l'arbre et les intrigues. */
async function dater(supabase: TypedClient, p: { fiche: BlockRow; date: NonNullable<ReturnType<typeof sceneCalendarDate>>; userId: string }): Promise<void> {
  const data = { ...((p.fiche.data ?? {}) as Record<string, unknown>), death: p.date };
  const r = await updateBlockContent(supabase, { id: p.fiche.id, expectedVersion: p.fiche.version, display: p.fiche.display, data, visibilityLevel: p.fiche.visibility_level, visibilityScopeId: p.fiche.visibility_scope_id, changedBy: p.userId });
  if (!r.ok) console.error("Années d'absence : date de mort non écrite sur la fiche", p.fiche.entity_id, r.reason);
}

/**
 * Les règnes pendant l'absence, pour un monde né d'une carte : sa fiche
 * « Chronologie du monde » porte le monde généré (les États) et la frise
 * (les maisons, les fins de règne). Un monde fait à la main n'a ni l'un ni
 * l'autre : rien ne change, rien n'est inventé.
 */
async function fairePasserLesRegnes(
  supabase: TypedClient,
  p: { worldId: string; userId: string; mois: number; graine: number; jours: number; scene: SceneState; anneeDuJour: number | null; longueurAn: number }
): Promise<Succession[]> {
  const [fiche] = await listEntitiesByKinds(supabase, p.worldId, [WORLD_TIMELINE_KIND]);
  if (!fiche) return [];
  const blocs = await listBlocksByTypesForEntities(supabase, [fiche.id], ["generated_world", "timeline"]);
  const genere = zGeneratedWorldBlockData.safeParse(blocs.find((b) => b.block_type === "generated_world")?.data);
  const blocFrise = blocs.find((b) => b.block_type === "timeline");
  const frise = zTimelineBlockData.safeParse(blocFrise?.data);
  if (!genere.success || !blocFrise || !frise.success) return [];

  const etats = genere.data.world.states.map((s) => ({ id: s.id, name: s.name }));
  const depuisAnnee = p.anneeDuJour ?? genere.data.world.presentYear + Math.floor((p.scene.time.day - 1) / p.longueurAn);
  const r = successionsApres({
    regnes: regnesDeLaFrise(frise.data.entries, etats),
    etats,
    depuisAnnee,
    mois: p.mois,
    graine: p.graine,
    depuisJour: p.scene.time.day,
    maisons: frise.data.entries.map((e) => houseNameOfTitle(e.title)).filter((n): n is string => n !== null),
  });
  if (r.entrees.length === 0) return [];
  const ecrit = await updateBlockContent(supabase, {
    id: blocFrise.id,
    expectedVersion: blocFrise.version,
    display: blocFrise.display,
    data: { ...frise.data, entries: [...frise.data.entries, ...r.entrees] },
    visibilityLevel: blocFrise.visibility_level,
    visibilityScopeId: blocFrise.visibility_scope_id,
    changedBy: p.userId,
  });
  // Pas écrites, les successions ne sont pas racontées : la narration ne dit que ce que le monde garde.
  if (!ecrit.ok) {
    console.error("Années d'absence : avènements non écrits dans la frise", p.worldId, ecrit.reason);
    return [];
  }
  return r.successions;
}
