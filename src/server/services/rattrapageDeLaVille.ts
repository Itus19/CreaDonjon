import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CalendarConfig } from "@/src/core/calendar/types";
import { saisonDeLaSimulation, type SceneState } from "@/src/core/rules/scene";
import { NEWS_KEPT } from "@/src/core/rules/sceneLife";
import { zGeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import { zTimelineBlockData } from "@/src/core/schemas/blocks/timeline";
import { WORLD_TIMELINE_KIND } from "@/src/core/timeline/worldTimeline";
import { entreesDesEvenements, fusionnerEntrees } from "@/src/core/worldgen/history/absence";
import { avecLaNatureDe } from "@/src/core/worldgen/history/present";
import { rattraper } from "@/src/core/worldgen/history/rattrapage";
import { laVisite, phraseDuChangement, type VisiteDeVille } from "@/src/core/worldgen/history/visite";
import { VISITES_GARDEES } from "@/src/core/worldgen/history/visiteDeVille";
import { compresserInstantane, decompresserInstantane } from "@/src/core/worldgen/history/sim/instantane";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByKinds } from "@/src/server/repos/entities";
import { updateBlockContent } from "@/src/server/services/blocks";
import { readGameSeed } from "@/src/server/services/tableSettings";
import { getCalendar } from "@/src/server/services/worlds";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-201 (spec §8, lignes directrices, ADR 0137) — le rattrapage de la ville
 * où se trouve le personnage, à son arrivée (`setScene`) et à chaque
 * changement de saison s'il y reste (`turnLoop`).
 *
 * 1. La ville vit les saisons entières de l'année en cours écoulées depuis sa
 *    dernière simulation (`rattraper`, noyau) ; l'instantané gardé est récrit
 *    avec la version lue du monde généré : si un autre onglet l'a déjà fait,
 *    l'écriture est refusée et rien ne change (la prochaine saison le refera).
 * 2. Ce que le rattrapage a écrit (fléaux, famine) entre dans la frise, public :
 *    le personnage est là.
 * 3. La visite est comparée à la précédente (`laVisite`) : ce qui se voit
 *    devient une nouvelle de la scène, faits établis du tour suivant ; les
 *    chiffres et la cause lointaine vont au MJ seul (`retourEnVille`, ADR 0117).
 *
 * Coût (docs/QUOTAS.md) : rien tant que la saison de la ville n'a pas changé
 * depuis la dernière visite (une lecture du calendrier quand il n'est pas
 * fourni) ; sinon deux lectures (la fiche de la frise, ses blocs) et au plus
 * deux écritures (le monde généré, la frise), une fois par ville et par saison.
 */
export async function rattraperLaVilleDeLaScene(
  supabase: TypedClient,
  p: { campaignId: string; worldId: string; userId: string; scene: SceneState; calendrier?: CalendarConfig }
): Promise<SceneState> {
  const life = p.scene.life;
  const cityId = life && life.locationId === p.scene.locationId ? (life.cityId ?? null) : null;
  // Hors de la ville du retour, ce que le MJ savait de ses changements ne sert plus.
  let scene = p.scene.retourEnVille && p.scene.retourEnVille.cityId !== cityId ? sansRetour(p.scene) : p.scene;
  const siteId = life?.settlement.siteId;
  if (!cityId || !siteId) return scene;

  const calendrier = p.calendrier ?? (await getCalendar(supabase, p.worldId));
  const date = saisonDeLaSimulation(scene.time.day, calendrier);
  if (!date) return scene;
  const quand = date.annee * 4 + date.saison;
  const avant = scene.visitesDesVilles?.[siteId] ?? null;
  // Même saison que la dernière visite : ni le rattrapage ni le pas annuel n'ont pu changer la ville.
  if (avant && avant.quand === quand) return scene;

  const [fiche] = await listEntitiesByKinds(supabase, p.worldId, [WORLD_TIMELINE_KIND]);
  if (!fiche) return scene;
  const blocs = await listBlocksByTypesForEntities(supabase, [fiche.id], ["generated_world", "timeline"]);
  const blocGenere = blocs.find((b) => b.block_type === "generated_world");
  const genere = zGeneratedWorldBlockData.safeParse(blocGenere?.data);
  if (!blocGenere || !genere.success || !genere.data.simulation) return scene;
  const g = genere.data;
  const simulation = g.simulation!;

  let instantane;
  try {
    instantane = await decompresserInstantane(simulation);
  } catch (err) {
    console.error("Rattrapage de la ville : l'état de la simulation est illisible ; la ville ne bouge pas", p.worldId, err);
    return scene;
  }
  const graine = await readGameSeed(supabase, p.campaignId);
  const r = rattraper({ instantane, world: g.world, siteId, jusqua: date, graineDePartie: graine });

  if (r.changements.saisons > 0) {
    const ecrit = await updateBlockContent(supabase, {
      id: blocGenere.id,
      expectedVersion: blocGenere.version,
      display: blocGenere.display,
      data: { ...g, ...(g.history ? { history: avecLaNatureDe(g.history, siteId, r.changements.nature) } : {}), simulation: await compresserInstantane(r.instantane) },
      visibilityLevel: blocGenere.visibility_level,
      visibilityScopeId: blocGenere.visibility_scope_id,
      changedBy: p.userId,
    });
    if (!ecrit.ok) {
      // Un autre onglet a rattrapé la ville (ou fait passer l'année) : on ne dit rien de ce qu'on n'a pas écrit.
      console.error("Rattrapage de la ville : monde généré non écrit", p.worldId, ecrit.reason);
      return scene;
    }
    instantane = r.instantane;
    await ecrireLaFrise(supabase, { userId: p.userId, blocs, r, world: g.world, siteId, annee: instantane.etat.year });
  }

  const v = laVisite({ instantane, world: g.world, siteId, quand, avant, rattrapage: r.changements.saisons > 0 ? r.changements : null });
  if (!v) return scene;
  scene = { ...scene, visitesDesVilles: garderLesVisites({ ...(scene.visitesDesVilles ?? {}), [siteId]: v.visite }) };
  const nom = g.world.sites.find((s) => s.id === siteId)?.name ?? "la ville";
  scene = v.secret ? { ...scene, retourEnVille: { cityId, nom, secret: v.secret.slice(0, 1000) } } : sansRetour(scene);
  if (v.visibles.length === 0 || !scene.life) return scene;
  const deja = new Set(scene.life.news.map((n) => n.id));
  const nouvelles = v.visibles
    .map((c, k) => ({ id: `histoire-${siteId}-${quand}-${k}`, name: phraseDuChangement(c, nom).slice(0, 300), change: "event" as const, told: false }))
    .filter((n) => !deja.has(n.id));
  return { ...scene, life: { ...scene.life, news: [...scene.life.news, ...nouvelles].slice(-NEWS_KEPT) } };
}

function sansRetour(scene: SceneState): SceneState {
  const suite = { ...scene };
  delete suite.retourEnVille;
  return suite;
}

/** Les visites les plus récentes, `VISITES_GARDEES` au plus. */
function garderLesVisites(visites: Record<string, VisiteDeVille>): Record<string, VisiteDeVille> {
  const triees = Object.entries(visites).sort((a, b) => b[1].quand - a[1].quand);
  return Object.fromEntries(triees.slice(0, VISITES_GARDEES));
}

/** Ce que le rattrapage a écrit entre dans la frise ; sans elle, le récit de l'arrivée se fait quand même. */
async function ecrireLaFrise(
  supabase: TypedClient,
  p: { userId: string; blocs: Awaited<ReturnType<typeof listBlocksByTypesForEntities>>; r: ReturnType<typeof rattraper>; world: Parameters<typeof rattraper>[0]["world"]; siteId: string; annee: number }
): Promise<void> {
  if (p.r.events.length === 0) return;
  const blocFrise = p.blocs.find((b) => b.block_type === "timeline");
  const frise = zTimelineBlockData.safeParse(blocFrise?.data);
  if (!blocFrise || !frise.success) return;
  const nouvelles = entreesDesEvenements({ racontes: p.r.events, world: p.world, debut: p.annee, jusquA: p.annee + 1, ici: { etat: null, villesConnuesProches: new Set([p.siteId]) } });
  if (nouvelles.length === 0) return;
  const ecrit = await updateBlockContent(supabase, {
    id: blocFrise.id,
    expectedVersion: blocFrise.version,
    display: blocFrise.display,
    data: { ...frise.data, entries: fusionnerEntrees(frise.data.entries, nouvelles) },
    visibilityLevel: blocFrise.visibility_level,
    visibilityScopeId: blocFrise.visibility_scope_id,
    changedBy: p.userId,
  });
  if (!ecrit.ok) console.error("Rattrapage de la ville : la frise n'a pas pu s'écrire", blocFrise.entity_id, ecrit.reason);
}
