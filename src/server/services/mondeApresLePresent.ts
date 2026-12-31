import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { villesQuiOntChange, type GuerreRacontee, type VilleRacontee } from "@/src/core/rules/annees";
import { anneeDuJourDeJeu, type SceneState } from "@/src/core/rules/scene";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import { zTimelineBlockData, type TimelineEntry } from "@/src/core/schemas/blocks/timeline";
import { zSettlementBlockData, type SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { zTextBlockData } from "@/src/core/schemas/blocks/text";
import type { HistorySummary } from "@/src/core/schemas/blocks/historySummary";
import { WORLD_TIMELINE_KIND } from "@/src/core/timeline/worldTimeline";
import { blockLabel } from "@/src/core/ai/npcPortrait";
import { regnesDeLaFrise, successionsApres, type Succession, type TroneApres } from "@/src/core/worldgen/history/apres";
import { languesDesEtats } from "@/src/core/worldgen/langue";
import { viesDesEtats } from "@/src/core/worldgen/longevite";
import { avecLesVivres } from "@/src/core/economie/vivres";
import { villesRetirees } from "@/src/core/worldgen/retouches/monde";
import { fusionnerEntrees, nomDeGuerre, resumeApres, vivreLAbsence, type AbsenceDuMonde } from "@/src/core/worldgen/history/absence";
import { ajouterAuBlocHistoire, lignesDesEntrees, TITRE_HISTOIRE } from "@/src/core/worldgen/history/histoire";
import { loisDEtat } from "@/src/core/fonctions/gouvernement";
import type { EditEcrit } from "@/src/core/worldgen/history/sim/contestations";
import type { PouvoirEcrit } from "@/src/core/worldgen/politiqueEnVille";
import type { FaitQuiPese } from "@/src/core/worldgen/history/sim/faits";
import { compresserInstantane, decompresserInstantane, type InstantaneGarde } from "@/src/core/worldgen/history/sim/instantane";
import { houseNameOfTitle } from "@/src/core/worldgen/history/timeline";
import { suivreLHistoire, zRegimeBlockData } from "@/src/core/worldgen/regime";
import { climatApres, villeApresLesAnnees } from "@/src/core/worldgen/toWorldExport";
import type { AbstractWorld } from "@/src/core/worldgen/world";
import type { CalendarConfig } from "@/src/core/calendar/types";
import { listBlocksByTypeForEntities, listBlocksByTypesForEntities, type BlockRow } from "@/src/server/repos/blocks";
import { listEntitiesByKinds } from "@/src/server/repos/entities";
import { listRelationsOfTypeFromSources } from "@/src/server/repos/relations";
import { updateBlockContent } from "@/src/server/services/blocks";
import { ecrireLeMonde, lireLeMondeEtSesBlocs } from "@/src/server/services/carteDuMonde";
import { rassemblerLesFaits, souverainsMorts } from "@/src/server/services/faitsQuiPesent";
import { addRelation, removeRelation } from "@/src/server/services/relations";
import { readGameSeed } from "@/src/server/services/tableSettings";
import { getCalendar } from "@/src/server/services/worlds";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-196 (ADR 0137, spec §8, lignes directrices) — le monde après le
 * présent, pour les deux moments où des années passent : une absence (la
 * relève, ADR 0135) et une année de jeu que l'horloge de la scène franchit.
 * Un seul chemin : relire l'état gardé de la simulation, faire vivre les
 * années (`vivreLAbsence`), écrire le tout.
 *
 * **Une seule fois.** Le monde généré porte la dernière année simulée
 * (`simulation.derniereAnnee`) et s'écrit le premier, avec sa version lue :
 * si un autre onglet ou un double envoi l'a déjà fait avancer, l'écriture est
 * refusée (version périmée) et rien d'autre ne s'écrit. Une année déjà passée
 * ne repasse pas.
 *
 * **Ce qui s'écrit**, dans cet ordre : le monde généré (monde, état de la
 * simulation, résumé de l'histoire et son présent), la frise, les pages des
 * villes déjà nées (population, présent, climat, État ; V4-220 : l'équilibre
 * de leur régime suit leur présent), et la section
 * « Histoire » des pages déjà nées que les entrées nouvelles citent.
 *
 * V4-220 — **ce qui s'est passé en jeu pèse** : les faits de la partie
 * (`faitsQuiPesent.ts`) passent au pas de leur année.
 */

export interface AnneesDuMonde {
  /** Les années que le monde a vécues (0 : déjà passées, ou monde sans état gardé). */
  passees: number;
  successions: Succession[];
  guerres: GuerreRacontee[];
  conquetes: { year: number; ville: string; de: string; vers: string }[];
  villes: VilleRacontee[];
}

const RIEN: AnneesDuMonde = { passees: 0, successions: [], guerres: [], conquetes: [], villes: [] };

/** Les règnes à faire passer, une fois qu'on sait d'où part le monde (`apres.ts` lit la frise). */
export type RegnesApres = (p: { entries: readonly TimelineEntry[]; world: AbstractWorld; derniereAnnee: number | null; morts: ReadonlyMap<string, number>; trones?: ReadonlyMap<string, TroneApres> }) => { entrees: TimelineEntry[]; successions: Succession[] };

export async function faireVivreLesAnnees(
  supabase: TypedClient,
  p: {
    campaignId: string;
    worldId: string;
    userId: string;
    graine: number;
    scene: SceneState;
    calendrier: CalendarConfig;
    /** L'année du retour (ou ce qui la calcule depuis le monde, quand le calendrier n'a pas d'année) : le monde vit jusqu'à la veille. */
    jusquA: number | ((world: AbstractWorld) => number);
    regnes: RegnesApres;
    sansEtatGarde: "regnes" | "rien";
  }
): Promise<AnneesDuMonde> {
  const [fiche] = await listEntitiesByKinds(supabase, p.worldId, [WORLD_TIMELINE_KIND]);
  if (!fiche) return RIEN;
  // V4-285 : le monde rassemblé de ses trois blocs, et la frise, en une lecture.
  const { carte, blocs } = await lireLeMondeEtSesBlocs(supabase, fiche.id, ["timeline"]);
  const blocFrise = blocs.find((b) => b.block_type === "timeline");
  const frise = zTimelineBlockData.safeParse(blocFrise?.data);
  if (!carte || !blocFrise || !frise.success) return RIEN;

  // V5-14 : la simulation vit sur la carte tirée ; ce que le MJ a retiré lui est dit comme une page du wiki.
  const g = carte.tire;
  const simulation = g.simulation;
  const jusquA = typeof p.jusquA === "number" ? p.jusquA : p.jusquA(g.world);
  // Une année déjà passée ne repasse pas : ni le monde, ni les règnes.
  if (simulation && simulation.derniereAnnee >= jusquA - 1) return RIEN;
  if (!simulation && p.sansEtatGarde === "rien") return RIEN;

  const absence = simulation ? await vivreLeMonde(supabase, { ...p, jusquA, generated: g, retirees: villesRetirees(carte.retouches.edits), entries: frise.data.entries, simulation }) : null;
  // V4-44 : quand le monde a vécu ces années, les règnes finissent aux dates et selon les lois qu'il a jouées.
  const regnes = p.regnes({ entries: frise.data.entries, world: g.world, derniereAnnee: simulation?.derniereAnnee ?? null, morts: souverainsMorts(absence?.faits ?? []), ...(absence ? { trones: absence.trones } : {}) });

  // 1. Le monde généré d'abord : c'est lui qui dit qu'une année est passée (version lue, sinon refus). V4-285 : la
  // saison d'abord, car son instantané porte l'année vécue (un second onglet est refusé là) ; puis la carte.
  if (absence) {
    const resume = g.history ? avecLesVivres(absence.world, resumeApres(g.history, absence)) : undefined;
    const world: AbstractWorld = { ...absence.world, sites: absence.world.sites.map((s) => climatDuSite(s, resume)) };
    const data: GeneratedWorldBlockData = { ...g, world, simulation: await compresserInstantane(absence.instantane), ...(resume ? { history: resume } : {}) };
    const ecrit = await ecrireLeMonde(supabase, { carte, suivant: data, parties: ["saison", "carte"], userId: p.userId });
    if (!ecrit.ok) {
      // Un autre onglet a déjà fait passer ces années (ou l'écriture a échoué) : rien d'autre ne s'écrit.
      console.error("Monde après le présent : monde généré non écrit, les années ne passent pas", p.worldId, ecrit.reason);
      return RIEN;
    }
    absence.world = world;
    absence.resume = resume;
  }

  // 2. La frise : les règnes, et les entrées des années vécues.
  const nouvelles = [...(absence?.entrees ?? []), ...regnes.entrees];
  if (nouvelles.length > 0) {
    const entries = fusionnerEntrees(frise.data.entries, nouvelles);
    const ecrit = await updateBlockContent(supabase, { id: blocFrise.id, expectedVersion: blocFrise.version, display: blocFrise.display, data: { ...frise.data, entries }, visibilityLevel: blocFrise.visibility_level, visibilityScopeId: blocFrise.visibility_scope_id, changedBy: p.userId, sansRevision: true });
    if (!ecrit.ok) {
      console.error("Monde après le présent : la frise n'a pas pu s'écrire ; rien n'est raconté", p.worldId, ecrit.reason);
      return { ...RIEN, passees: absence?.annees ?? 0 };
    }
  }
  if (!absence) return { ...RIEN, successions: regnes.successions };

  // 3. Les pages déjà nées : villes, puis sections « Histoire ».
  await mettreAJourLesVilles(supabase, { worldId: p.worldId, userId: p.userId, places: g.places, factions: g.factions, absence });
  await ecrireLesSectionsHistoire(supabase, { userId: p.userId, places: g.places, factions: g.factions, entrees: absence.entrees, decisions: absence.decisions });

  const etats = g.world.states;
  const autres = new Map(absence.autresEtats.map((e) => [e.id, e.name]));
  const nomDEtat = (id: string) => etats.find((e) => e.id === id)?.name ?? autres.get(id) ?? id;
  const nomDeVille = (id: string) => g.world.sites.find((s) => s.id === id)?.name ?? id;
  const placees = new Set(g.places.map((pl) => pl.siteId));
  return {
    passees: absence.annees,
    successions: regnes.successions,
    // Seul ce que le personnage a pu apprendre se raconte (la frise garde le reste pour le MJ).
    guerres: absence.guerres.filter((x) => x.public).map((x) => ({ nom: nomDeGuerre(x, nomDEtat), debut: x.debut, fin: x.fin, vainqueurs: x.vainqueurs.length ? x.vainqueurs.map(nomDEtat).join(" et ") : null })),
    conquetes: absence.conquetes.filter((c) => c.public).map((c) => ({ year: c.year, ville: nomDeVille(c.siteId), de: nomDEtat(c.de), vers: nomDEtat(c.vers) })),
    // Seules les villes qu'on connaît de nom (celles qui ont leur page) se racontent.
    villes: villesQuiOntChange(absence.populations.filter((v) => placees.has(v.siteId)).map((v) => ({ nom: nomDeVille(v.siteId), avant: v.avant, apres: v.apres }))),
  };
}

/**
 * V3.2-196 — une année de jeu : quand l'horloge de la scène passe de l'année
 * `Y` à `Y + 1`, le monde vit l'année `Y` (lignes directrices : « quelle
 * année ? »). Une lecture (le calendrier) quand l'année ne change pas ; sinon
 * le chemin commun, qui ne fait passer qu'une fois chaque année. Un monde
 * sans état gardé ne bouge pas en cours de partie.
 */
export async function faireVivreLAnneeDeJeu(
  supabase: TypedClient,
  p: { campaignId: string; worldId: string; userId: string; jourAvant: number; scene: SceneState }
): Promise<AnneesDuMonde> {
  const calendrier = await getCalendar(supabase, p.worldId);
  const avant = anneeDuJourDeJeu(p.jourAvant, calendrier);
  const apres = anneeDuJourDeJeu(p.scene.time.day, calendrier);
  if (avant === null || apres === null || apres <= avant) return RIEN;
  const graine = await readGameSeed(supabase, p.campaignId);
  return faireVivreLesAnnees(supabase, {
    campaignId: p.campaignId,
    worldId: p.worldId,
    userId: p.userId,
    graine,
    scene: p.scene,
    calendrier,
    jusquA: apres,
    sansEtatGarde: "rien",
    regnes: ({ entries, world, derniereAnnee, morts, trones }) => {
      const depuis = (derniereAnnee ?? avant - 1) + 1;
      const etats = world.states.map((s) => ({ id: s.id, name: s.name }));
      const r = successionsApres({
        regnes: regnesDeLaFrise(entries, etats),
        etats,
        depuisAnnee: depuis,
        mois: 12 * Math.max(0, apres - depuis),
        graine,
        depuisJour: p.scene.time.day,
        maisons: entries.map((e) => houseNameOfTitle(e.title)).filter((n): n is string => n !== null),
        morts,
        langues: languesDesEtats(world),
        vies: viesDesEtats(world),
        ...(trones ? { trones } : {}),
      });
      return { entrees: r.entrees, successions: r.successions };
    },
  });
}

function climatDuSite(site: AbstractWorld["sites"][number], resume: HistorySummary | undefined): AbstractWorld["sites"][number] {
  if (!resume) return site;
  const climate = climatApres(site.settlement.climate, resume, site.id, site.regionId);
  const settlement = { ...site.settlement };
  delete settlement.climate;
  return { ...site, settlement: climate ? { ...settlement, climate } : settlement };
}

/** Au plus deux liens entre le personnage et une ville qu'il connaît pour qu'il en ait des nouvelles (« à moins de trois liens »). */
const LIENS_DES_NOUVELLES = 2;

type Vecu = AbsenceDuMonde & { blocsDesVilles: BlockRow[]; regimes: BlockRow[]; faits: FaitQuiPese[]; resume?: HistorySummary };

/**
 * Lit ce que les années doivent au wiki (populations et États des pages des
 * villes, où se trouve le personnage), relit l'instantané et fait vivre les
 * années. Trois lectures : les blocs « Ville » et « Régime », les `part_of` des
 * villes et celui du lieu de la scène ; puis celles des faits de la partie.
 */
async function vivreLeMonde(
  supabase: TypedClient,
  p: { campaignId: string; worldId: string; graine: number; scene: SceneState; calendrier: CalendarConfig; generated: GeneratedWorldBlockData; retirees: ReadonlyMap<string, number>; entries: readonly TimelineEntry[]; simulation: InstantaneGarde; jusquA: number }
): Promise<Vecu | null> {
  const world = p.generated.world;
  const pageDe = new Map(p.generated.places.map((pl) => [pl.siteId, pl.entity.id]));
  const villeDeLaPage = new Map(p.generated.places.map((pl) => [pl.entity.id, pl.siteId]));
  const etatDeLaFaction = new Map(p.generated.factions.map((f) => [f.entity.id, f.stateId]));
  const [blocs, liens, lieuDeLaScene] = await Promise.all([
    listBlocksByTypesForEntities(supabase, [...pageDe.values()], ["settlement", "regime"]),
    listRelationsOfTypeFromSources(supabase, { worldId: p.worldId, relationType: "part_of", sourceIds: [...pageDe.values()] }),
    listRelationsOfTypeFromSources(supabase, { worldId: p.worldId, relationType: "part_of", sourceIds: [p.scene.locationId] }),
  ]);

  const blocsDesVilles = blocs.filter((b) => b.block_type === "settlement");
  const regimes = blocs.filter((b) => b.block_type === "regime");

  // Le wiki l'emporte : la population de la page, et l'État de la carte dont elle fait partie.
  const populations = new Map<string, number>();
  for (const b of blocsDesVilles) {
    const lu = zSettlementBlockData.safeParse(b.data);
    const ville = villeDeLaPage.get(b.entity_id);
    if (lu.success && ville) populations.set(ville, lu.data.population);
  }
  // V5-14 : une ville retirée par le MJ est une ruine dès cette année-là, qu'elle ait sa page ou non.
  for (const [ville, population] of p.retirees) populations.set(ville, population);
  // V4-277 : et ce que le MJ a écrit du pouvoir.
  const pouvoirs = new Map<string, PouvoirEcrit>();
  for (const b of regimes) {
    const lu = zRegimeBlockData.safeParse(b.data);
    const ville = villeDeLaPage.get(b.entity_id);
    if (lu.success && lu.data.power && ville) pouvoirs.set(ville, lu.data.power);
  }
  // V4-298 : ce que le personnage au trône a décidé s'écrit comme la parole du MJ. Parti, ses lois ne tiennent plus que
  // par qui les garde : on les pose une dernière fois, l'année de son départ.
  const edits = new Map<string, EditEcrit[]>();
  for (const [cityId, g] of Object.entries(p.scene.gouvernements ?? {})) {
    const capitale = villeDeLaPage.get(cityId);
    if (!capitale || (g.parti !== undefined && g.parti <= p.simulation.derniereAnnee)) continue;
    const dit = loisDEtat(g);
    if (dit.laws.length + dit.edits.length === 0) continue;
    const ecrit = pouvoirs.get(capitale) ?? { axes: {}, laws: [] };
    pouvoirs.set(capitale, { ...ecrit, laws: [...ecrit.laws.filter((l) => !dit.laws.some((x) => x.law === l.law)), ...dit.laws] });
    edits.set(capitale, dit.edits);
  }
  const maitres = new Map<string, string>();
  for (const l of liens) {
    const ville = villeDeLaPage.get(l.source_entity_id);
    const etat = etatDeLaFaction.get(l.target_entity_id);
    if (ville && etat) maitres.set(ville, etat);
  }

  // Où est le personnage : la ville de la scène, ou celle dont le lieu de la scène fait partie.
  const ville = villeDeLaPage.get(p.scene.locationId) ?? lieuDeLaScene.map((l) => villeDeLaPage.get(l.target_entity_id)).find((v) => v !== undefined) ?? null;
  const ici = { etat: ville ? (world.sites.find((s) => s.id === ville)?.stateId ?? null) : null, villesConnuesProches: ville ? villesProches(world, ville, LIENS_DES_NOUVELLES, pageDe) : new Set<string>() };

  let instantane;
  try {
    instantane = await decompresserInstantane(p.simulation);
  } catch (err) {
    console.error("Monde après le présent : l'état de la simulation est illisible ; le monde ne bouge pas", p.worldId, err);
    return null;
  }
  let faits: FaitQuiPese[] = [];
  try {
    faits = await rassemblerLesFaits(supabase, { campaignId: p.campaignId, worldId: p.worldId, scene: p.scene, calendrier: p.calendrier, generated: p.generated, entries: p.entries, regimes, derniereAnnee: p.simulation.derniereAnnee, jusquA: p.jusquA });
  } catch (err) {
    // L'année ne se rejouera pas, mais un monde arrêté pour toujours serait pire : elle passe avec les faits de la scène.
    console.error("Monde après le présent : les faits de la partie n'ont pas pu se lire tous", p.worldId, err);
    faits = p.scene.faitsQuiPesent ?? [];
  }
  const absence = vivreLAbsence({ world, instantane, jusquA: p.jusquA, graineDePartie: p.graine, wiki: { populations, maitres, pouvoirs, edits }, faits, ici, trones: tronesDeLaPartie(world, p.entries, p.scene, villeDeLaPage) });
  return { ...absence, blocsDesVilles, regimes, faits };
}

/** V4-364 — depuis quand on règne dans chaque État, d'après la frise, et les trônes que le personnage tient. */
function tronesDeLaPartie(world: AbstractWorld, entries: readonly TimelineEntry[], scene: SceneState, villeDeLaPage: ReadonlyMap<string, string>): { regnants: Map<string, number>; duPersonnage: string[] } {
  const regnes = regnesDeLaFrise(entries, world.states.map((s) => ({ id: s.id, name: s.name })));
  const capitales = new Set(Object.values(scene.fonctions ?? {}).flatMap((l) => l.filter((t) => t.fonction.genre === "ruler").map((t) => villeDeLaPage.get(t.fonction.cityId))));
  return {
    regnants: new Map(Object.values(regnes).flatMap((r) => (typeof r.depuis === "number" ? [[r.stateId, r.depuis] as const] : []))),
    duPersonnage: world.sites.flatMap((s) => (s.stateId !== null && capitales.has(s.id) ? [s.stateId] : [])),
  };
}

/** Les villes qui ont leur page à au plus `liens` routes d'une ville (elle comprise). */
function villesProches(world: AbstractWorld, depart: string, liens: number, pages: ReadonlyMap<string, string>): Set<string> {
  const voisins = new Map<string, string[]>();
  for (const l of world.links) {
    voisins.set(l.a, [...(voisins.get(l.a) ?? []), l.b]);
    voisins.set(l.b, [...(voisins.get(l.b) ?? []), l.a]);
  }
  const vues = new Set([depart]);
  let front = [depart];
  for (let k = 0; k < liens; k++) {
    front = front.flatMap((v) => voisins.get(v) ?? []).filter((v) => !vues.has(v));
    for (const v of front) vues.add(v);
  }
  return new Set([...vues].filter((v) => pages.has(v)));
}

/**
 * Les villes qui ont leur page : leur bloc « Ville » prend la population, le
 * présent et le climat nouveaux (une écriture seulement s'il change), son
 * régime suit ce présent (V4-220 : une famine finie rend la prospérité), et une
 * ville qui a changé d'État change de `part_of` (l'ancien État, puis le
 * nouveau, quand il a sa page de faction).
 */
async function mettreAJourLesVilles(
  supabase: TypedClient,
  p: { worldId: string; userId: string; places: readonly { siteId: string; entity: { id: string } }[]; factions: readonly { stateId: string; entity: { id: string } }[]; absence: Vecu }
): Promise<void> {
  const pageDe = new Map(p.places.map((pl) => [pl.siteId, pl.entity.id]));
  const factionDe = new Map(p.factions.map((f) => [f.stateId, f.entity.id]));
  for (const site of p.absence.world.sites) {
    const bloc = p.absence.blocsDesVilles.find((b) => b.entity_id === pageDe.get(site.id));
    const lu = zSettlementBlockData.safeParse(bloc?.data);
    if (!bloc || !lu.success) continue;
    const data = villeApresLesAnnees(lu.data, site, p.absence.resume, p.absence.world);
    if (JSON.stringify(data) === JSON.stringify(lu.data)) continue;
    const r = await updateBlockContent(supabase, { id: bloc.id, expectedVersion: bloc.version, display: bloc.display, data, visibilityLevel: bloc.visibility_level, visibilityScopeId: bloc.visibility_scope_id, changedBy: p.userId });
    if (!r.ok) {
      console.error("Monde après le présent : bloc Ville non écrit", bloc.entity_id, r.reason);
      continue;
    }
    await accorderLeRegime(supabase, { userId: p.userId, bloc: p.absence.regimes.find((b) => b.entity_id === bloc.entity_id), avant: lu.data, apres: data });
  }

  const changees = p.absence.maitres.filter((c) => pageDe.has(c.siteId));
  if (changees.length === 0) return;
  const liens = await listRelationsOfTypeFromSources(supabase, { worldId: p.worldId, relationType: "part_of", sourceIds: changees.map((c) => pageDe.get(c.siteId)!) });
  for (const c of changees) {
    const ville = pageDe.get(c.siteId)!;
    const ancien = c.de === null ? undefined : factionDe.get(c.de);
    const lien = ancien ? liens.find((l) => l.source_entity_id === ville && l.target_entity_id === ancien) : undefined;
    if (lien) await removeRelation(supabase, lien.id);
    const vers = c.vers === null ? undefined : factionDe.get(c.vers);
    if (!vers) continue;
    const ajout = await addRelation(supabase, { worldId: p.worldId, sourceEntityId: ville, targetEntityId: vers, relationType: "part_of", visibilityLevel: lien?.visibility_level ?? "gm", visibilityScopeId: null, createdBy: p.userId });
    if (!ajout.ok && ajout.reason !== "duplicate") console.error("Monde après le présent : la ville n'a pas changé d'État", ville, ajout.reason);
  }
}

/** V4-220 (§13.8) — l'équilibre d'une ville suit le présent de l'histoire : seul l'écart entre l'ancien et le nouveau s'écrit. */
export async function accorderLeRegime(supabase: TypedClient, p: { userId: string; bloc: BlockRow | undefined; avant: SettlementBlockData; apres: SettlementBlockData }): Promise<void> {
  const lu = zRegimeBlockData.safeParse(p.bloc?.data);
  if (!p.bloc || !lu.success) return;
  const data = suivreLHistoire(lu.data, p.avant, p.apres);
  if (!data) return;
  const r = await updateBlockContent(supabase, { id: p.bloc.id, expectedVersion: p.bloc.version, display: p.bloc.display, data, visibilityLevel: p.bloc.visibility_level, visibilityScopeId: p.bloc.visibility_scope_id, changedBy: p.userId });
  if (!r.ok) console.error("Régime d'une ville non accordé à son histoire", p.bloc.entity_id, r.reason);
}

/**
 * La section « Histoire » des pages déjà nées (villes et États) que les
 * entrées nouvelles citent : les lignes s'ajoutent à la fin, réservées au MJ.
 * Une lecture (les blocs `text` de ces pages), une écriture par page citée.
 */
async function ecrireLesSectionsHistoire(
  supabase: TypedClient,
  p: { userId: string; places: readonly { siteId: string; entity: { id: string } }[]; factions: readonly { stateId: string; entity: { id: string } }[]; entrees: readonly TimelineEntry[]; decisions: AbsenceDuMonde["decisions"] }
): Promise<void> {
  if (p.entrees.length === 0 && p.decisions.length === 0) return;
  const sujets = [...p.places.map((pl) => ({ id: pl.siteId, page: pl.entity.id })), ...p.factions.map((f) => ({ id: f.stateId, page: f.entity.id }))]
    .map((s) => ({ ...s, lignes: [...lignesDesEntrees(p.entrees, s.id), ...p.decisions.filter((d) => d.stateId === s.id).map((d) => ({ year: d.year, text: d.text }))].sort((a, b) => a.year - b.year) }))
    .filter((s) => s.lignes.length > 0);
  if (sujets.length === 0) return;
  const blocs = await listBlocksByTypeForEntities(supabase, sujets.map((s) => s.page), "text");
  for (const s of sujets) {
    const bloc = blocs.find((b) => b.entity_id === s.page && blockLabel(b) === TITRE_HISTOIRE);
    const lu = zTextBlockData.safeParse(bloc?.data);
    if (!bloc || !lu.success) continue;
    const data = ajouterAuBlocHistoire(lu.data, s.lignes);
    if (!data) continue;
    const r = await updateBlockContent(supabase, { id: bloc.id, expectedVersion: bloc.version, display: bloc.display, data, visibilityLevel: bloc.visibility_level, visibilityScopeId: bloc.visibility_scope_id, changedBy: p.userId });
    if (!r.ok) console.error("Monde après le présent : section « Histoire » non écrite", bloc.entity_id, r.reason);
  }
}
