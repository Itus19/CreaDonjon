import "server-only";
import { marcheDeLaScene } from "@/src/server/services/commerceDuPersonnage";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CalendarConfig } from "@/src/core/calendar/types";
import { saisonDeLaSimulation, type SceneState } from "@/src/core/rules/scene";
import { NEWS_KEPT, presenceApresLesVies } from "@/src/core/rules/sceneLife";
import { avancerLesVies } from "@/src/core/rules/viesDesGens";
import { zSettlementBlockData, type SettlementHistoryPresent } from "@/src/core/schemas/blocks/settlement";
import { zTimelineBlockData } from "@/src/core/schemas/blocks/timeline";
import { WORLD_TIMELINE_KIND } from "@/src/core/timeline/worldTimeline";
import { avecLesVivres } from "@/src/core/economie/vivres";
import { entreesDesEvenements, fusionnerEntrees, presentApres } from "@/src/core/worldgen/history/absence";
import { avecLaNatureDe, presentDe, resumeApresLeRattrapage } from "@/src/core/worldgen/history/present";
import { rattraperLesVilles, villesAuMemePas } from "@/src/core/worldgen/history/rattrapage";
import { laVisite, phraseDuChangement, type VisiteDeVille } from "@/src/core/worldgen/history/visite";
import { VISITES_GARDEES } from "@/src/core/worldgen/history/visiteDeVille";
import { compresserInstantane, decompresserInstantane, depuisInstantane } from "@/src/core/worldgen/history/sim/instantane";
import { presentDeLaPage } from "@/src/core/worldgen/toWorldExport";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByKinds } from "@/src/server/repos/entities";
import { updateBlockContent } from "@/src/server/services/blocks";
import { accorderLeRegime } from "@/src/server/services/mondeApresLePresent";
import { ecrireLeMonde, lireLeMondeEtSesBlocs } from "@/src/server/services/carteDuMonde";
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
 * V4-220 : une lecture et deux écritures de plus (la page de la ville, son
 * régime) la saison où une famine ou une épidémie y commence ou y finit.
 * V4-286 : ses voisines à trois jours de route (dix au plus) rattrapent dans
 * le même calcul et la même écriture ; arrivé dans une voisine déjà à jour,
 * seule sa page s'accorde, si son présent a changé.
 * V4-274 : les vies des personnes rencontrées (réglage `vies`) avancent dans le
 * même passage : du calcul seul, aucune lecture ni écriture de plus.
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
  // V4-285 : le monde rassemblé de ses trois blocs, et la frise, en une lecture.
  const { carte, blocs } = await lireLeMondeEtSesBlocs(supabase, fiche.id, ["timeline"]);
  // V5-14 : la simulation vit sur la carte tirée, jamais sur celle que le MJ a retouchée.
  if (!carte?.tire.simulation) return scene;
  const g = carte.tire;
  // V5-14 : une ville ajoutée par le MJ n'a pas d'histoire à rattraper.
  if (!g.world.sites.some((s) => s.id === siteId)) return scene;
  const simulation = g.simulation!;

  let instantane;
  try {
    instantane = await decompresserInstantane(simulation);
  } catch (err) {
    console.error("Rattrapage de la ville : l'état de la simulation est illisible ; la ville ne bouge pas", p.worldId, err);
    return scene;
  }
  const graine = await readGameSeed(supabase, p.campaignId);
  // V4-286 : la ville et ses voisines à quelques jours de route, au même pas.
  const villes = villesAuMemePas(g.world, siteId);
  const r = rattraperLesVilles({ instantane, world: g.world, siteIds: villes, jusqua: date, graineDePartie: graine, faits: scene.faitsQuiPesent ?? [] });
  const ici = r.changements[0]!;
  let histoire = g.history ?? null;

  if (r.changements.some((c) => c.saisons > 0)) {
    // V4-220 : une famine ou une épidémie qui commence ou finit pendant ces saisons change le présent de chaque ville rattrapée, et d'elle seule.
    const etat = depuisInstantane(r.instantane);
    const frais = histoire ? presentApres(g.world, etat, r.events) : null;
    for (const c of r.changements) {
      if (c.saisons === 0 || !histoire || !frais) continue;
      histoire = avecLaNatureDe(resumeApresLeRattrapage(histoire, c.siteId, frais, etat.year) ?? histoire, c.siteId, c.nature);
    }
    if (histoire) histoire = avecLesVivres(g.world, histoire);
    // V4-285 : une saison ne change que le présent et l'instantané : seul le bloc de la saison s'écrit, une fois pour toutes les villes.
    const ecrit = await ecrireLeMonde(supabase, { carte, suivant: { ...g, ...(histoire ? { history: histoire } : {}), simulation: await compresserInstantane(r.instantane) }, parties: ["saison"], userId: p.userId });
    if (!ecrit.ok) {
      // Un autre onglet a rattrapé la ville (ou fait passer l'année) : on ne dit rien de ce qu'on n'a pas écrit.
      console.error("Rattrapage de la ville : monde généré non écrit", p.worldId, ecrit.reason);
      return scene;
    }
    instantane = r.instantane;
    await ecrireLaFrise(supabase, { userId: p.userId, blocs, r, world: g.world, siteId, annee: instantane.etat.year });
  }

  // V4-286 : la page de la ville prend son présent quand il a changé, ici ou déjà quand elle était voisine.
  const site = g.world.sites.find((s) => s.id === siteId);
  const present = histoire && site ? presentDe(siteId, histoire, site.regionId) : null;
  if (site && present && histoire && scene.life) {
    const page = presentDeLaPage(site, present, histoire, g.world);
    const tenu = scene.life.settlement.history_present;
    if (!tenu || JSON.stringify([tenu.famine, tenu.epidemic]) !== JSON.stringify([page.famine, page.epidemic])) scene = await accorderLaVille(supabase, { userId: p.userId, cityId, scene, present: page });
  }

  // V4-274 : les personnes rencontrées ici ont vécu, elles aussi ; ce qui a le plus changé se dit.
  let desGens: { id: string; phrase: string }[] = [];
  if (g.world.vies !== "vivantes") {
    if (scene.vies) scene = sansVies(scene);
  } else if (scene.life) {
    // V4-301 : qui tient quelque chose décide aussi d'après ce qui manque ici (la version de la carte, lue une fois par saison).
    const marche = scene.vies?.gens.some((v) => v.gestion && v.ville === cityId) ? await marcheDeLaScene(supabase, p.worldId, scene) : null;
    const suite = avancerLesVies(scene, { ville: cityId, settlement: scene.life.settlement, quand, marche });
    desGens = suite.nouvelles;
    scene = presenceApresLesVies({ ...scene, vies: suite.vies, ...(suite.fonctions ? { fonctions: suite.fonctions } : {}) });
    if (scene.life && desGens.length > 0) scene = { ...scene, life: { ...scene.life, news: [...scene.life.news, ...desGens.map((n) => ({ id: n.id.slice(0, 200), name: n.phrase.slice(0, 300), change: "event" as const, told: false }))].slice(-NEWS_KEPT) } };
  }

  const v = laVisite({ instantane, world: g.world, siteId, quand, avant, rattrapage: ici.saisons > 0 ? ici : null });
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

/** V4-220 — la page de la ville et son régime prennent son présent nouveau (une lecture, deux écritures au plus) ; la scène aussi, qui les a en mémoire. */
async function accorderLaVille(supabase: TypedClient, p: { userId: string; cityId: string; scene: SceneState; present: SettlementHistoryPresent }): Promise<SceneState> {
  const blocs = await listBlocksByTypesForEntities(supabase, [p.cityId], ["settlement", "regime"]);
  const bloc = blocs.find((b) => b.block_type === "settlement");
  const lu = zSettlementBlockData.safeParse(bloc?.data);
  if (bloc && lu.success) {
    const data = { ...lu.data, history_present: p.present };
    const ecrit = await updateBlockContent(supabase, { id: bloc.id, expectedVersion: bloc.version, display: bloc.display, data, visibilityLevel: bloc.visibility_level, visibilityScopeId: bloc.visibility_scope_id, changedBy: p.userId });
    if (ecrit.ok) await accorderLeRegime(supabase, { userId: p.userId, bloc: blocs.find((b) => b.block_type === "regime"), avant: lu.data, apres: data });
    else console.error("Rattrapage de la ville : bloc Ville non écrit", p.cityId, ecrit.reason);
  }
  return p.scene.life ? { ...p.scene, life: { ...p.scene.life, settlement: { ...p.scene.life.settlement, history_present: p.present } } } : p.scene;
}

function sansRetour(scene: SceneState): SceneState {
  const suite = { ...scene };
  delete suite.retourEnVille;
  return suite;
}

function sansVies(scene: SceneState): SceneState {
  const suite = { ...scene };
  delete suite.vies;
  return presenceApresLesVies(suite);
}

/** Les visites les plus récentes, `VISITES_GARDEES` au plus. */
function garderLesVisites(visites: Record<string, VisiteDeVille>): Record<string, VisiteDeVille> {
  const triees = Object.entries(visites).sort((a, b) => b[1].quand - a[1].quand);
  return Object.fromEntries(triees.slice(0, VISITES_GARDEES));
}

/** Ce que le rattrapage a écrit entre dans la frise ; sans elle, le récit de l'arrivée se fait quand même. */
async function ecrireLaFrise(
  supabase: TypedClient,
  p: { userId: string; blocs: Awaited<ReturnType<typeof listBlocksByTypesForEntities>>; r: ReturnType<typeof rattraperLesVilles>; world: Parameters<typeof rattraperLesVilles>[0]["world"]; siteId: string; annee: number }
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
    sansRevision: true,
  });
  if (!ecrit.ok) console.error("Rattrapage de la ville : la frise n'a pas pu s'écrire", blocFrise.entity_id, ecrit.reason);
}
