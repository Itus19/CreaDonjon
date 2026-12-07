import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { yearLength } from "@/src/core/calendar/sortKey";
import { ageFromCharacter, lifeDatesFromCharacter } from "@/src/core/genealogy/lifeDates";
import {
  faitsDeLAbsence,
  joursDAbsence,
  phraseDUneMortPendantLAbsence,
  phraseDUneNaissance,
  sceneApresLAbsence,
  tirerLesMorts,
  tirerLesNaissances,
  villesQuiOntChange,
  type DureeDAbsence,
  type GuerreRacontee,
  type PersonneDuMonde,
  type VilleRacontee,
} from "@/src/core/rules/annees";
import { sceneCalendarDate, type SceneState } from "@/src/core/rules/scene";
import { zGeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import { zTimelineBlockData } from "@/src/core/schemas/blocks/timeline";
import { WORLD_TIMELINE_KIND } from "@/src/core/timeline/worldTimeline";
import { regnesDeLaFrise, successionsApres, type Succession } from "@/src/core/worldgen/history/apres";
import { entreesDesGuerres, guerresApres, imposeesFinies, nomDeGuerre } from "@/src/core/worldgen/history/guerresApres";
import { givenName } from "@/src/core/worldgen/history/lineages";
import { houseNameOfTitle } from "@/src/core/worldgen/history/timeline";
import { zAbstractWorld } from "@/src/core/worldgen/world";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { defaultBlockData } from "@/src/core/schemas/blocks/registry";
import { addRelation, removeRelation } from "@/src/server/services/relations";
import { listFamilyRelationsForWorld, listRelationsOfTypeFromSources } from "@/src/server/repos/relations";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { createEntity } from "@/src/server/services/entities";
import { listBlocksByTypeForEntities, listBlocksByTypesForEntities, type BlockRow } from "@/src/server/repos/blocks";
import { listPcEntityIdsForWorld } from "@/src/server/repos/campaigns";
import { listEntitiesByKinds } from "@/src/server/repos/entities";
import { listRuntimeStatesForCampaign } from "@/src/server/repos/runtimeState";
import { zRuntimeState } from "@/src/core/schemas/runtimeState";
import { ecrireSurLaPage } from "@/src/server/services/pageDuDefunt";
import { applyRuntimeStateChange } from "@/src/server/services/runtimeState";
import { readGameSeed } from "@/src/server/services/tableSettings";
import { getCalendar } from "@/src/server/services/worlds";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-158 (ADR 0135, option B choisie par l'auteur) — Laisser passer des
 * années entre la mort et la relève. Le moteur fait vivre le monde de CETTE
 * partie (ADR 0126 : chaque partie a le sien), à graine fixe :
 * 1. qui meurt pendant l'absence, d'après l'âge et l'espèce : son état de
 *    jeu dans la partie (trois échecs aux jets contre la mort), sa date de
 *    mort sur sa fiche quand le calendrier la donne, un paragraphe public ;
 * 2. qui naît, des couples du wiki en âge d'avoir des enfants : une page
 *    neuve, sa fiche (naissance), ses liens `parent_of` ;
 * 3. pour un monde né d'une carte (frise et monde généré) : les règnes, les
 *    guerres, les villes prises et les populations ; la frise reçoit les
 *    entrées publiques, le monde généré les nouvelles frontières et
 *    populations, la page de chaque ville qui en a une sa population et son
 *    État (`part_of`) ;
 * 4. la scène avance du nombre de jours, et garde les faits que l'ouverture
 *    racontera (la narration ne les invente pas, règle 8).
 * Les âges suivent d'eux-mêmes (règle 16). Les intrigues et les semaines des
 * villes se rattrapent déjà à l'arrivée, bornées à six mois. Les sentiments
 * envers le défunt s'estompent au moment de l'héritage (`axesHerites`).
 *
 * `epargnes` : les personnes qui ne meurent pas (l'héritier choisi).
 *
 * Coût (docs/QUOTAS.md) : une fois par mort, sur demande. Huit lectures,
 * puis trois écritures par mort (au plus quarante), une dizaine par
 * naissance (au plus vingt), deux par ville prise ou changée qui a sa page,
 * une de frise et une de monde généré.
 */
export async function laisserPasserLesAnnees(
  supabase: TypedClient,
  p: { campaignId: string; worldId: string; userId: string; defuntId: string; mois: DureeDAbsence; scene: SceneState; epargnes: readonly string[] }
): Promise<SceneState> {
  const [calendrier, graine, gens, pjs, familles] = await Promise.all([
    getCalendar(supabase, p.worldId),
    readGameSeed(supabase, p.campaignId),
    listEntitiesByKinds(supabase, p.worldId, ["character", "npc"]),
    listPcEntityIdsForWorld(supabase, p.worldId),
    listFamilyRelationsForWorld(supabase, p.worldId),
  ]);
  const jours = joursDAbsence(p.mois, calendrier);
  const jourDuMois = (m: number) => p.scene.time.day + Math.round((jours * m) / p.mois) - 1;
  const aujourdhui = sceneCalendarDate(p.scene.time.day, calendrier);
  const exclus = new Set([p.defuntId, ...pjs, ...p.epargnes]);
  const candidats = gens.filter((g) => !exclus.has(g.id)).map((g) => g.id);
  const kindDe = new Map(gens.map((g) => [g.id, g.entity_kind]));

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

  // 1. Les morts.
  const morts = tirerLesMorts({ personnes, mois: p.mois, graine, depuisJour: p.scene.time.day });
  for (const mort of morts) {
    const date = sceneCalendarDate(jourDuMois(mort.moisDeLaMort), calendrier);
    await applyRuntimeStateChange(supabase, { entityId: mort.id, campaignId: p.campaignId, patch: { death_saves: { success: 0, fail: 3 } }, note: "Décès pendant l'absence", actor: "system" });
    const fiche = ficheDe.get(mort.id);
    if (fiche && date) await dater(supabase, { fiche, date, userId: p.userId });
    await ecrireSurLaPage(supabase, { entityId: mort.id, userId: p.userId, texte: phraseDUneMortPendantLAbsence(date?.year ?? null) });
  }

  // 2. Les naissances, des couples vivants du wiki.
  const vivants = new Map(personnes.map((x) => [x.id, x]));
  const couples = familles
    .filter((r) => (r.relation_type === "married_to" || r.relation_type === "partner_of") && vivants.has(r.source_entity_id) && vivants.has(r.target_entity_id))
    .map((r) => ({ a: vivants.get(r.source_entity_id)!, b: vivants.get(r.target_entity_id)! }));
  const naissances = tirerLesNaissances({ couples, mois: p.mois, graine, depuisJour: p.scene.time.day, morts: new Map(morts.map((m) => [m.id, m.moisDeLaMort])), prenom: givenName });
  const noms = new Map(gens.map((g) => [g.id, g.name]));
  let nes = 0;
  for (const n of naissances) {
    const jour = jourDuMois(n.moisDeNaissance);
    const ageAuRetour = Math.floor((p.mois - n.moisDeNaissance) / 12);
    if (await faireNaitre(supabase, { ...p, naissance: n, date: sceneCalendarDate(jour, calendrier), ageAuRetour, kind: kindDe.get(n.parents[0]) ?? "character", ficheParent: ficheDe.get(n.parents[0]) ?? null, noms })) nes += 1;
  }

  // 3. Le monde : règnes, guerres, villes.
  const monde = await faireVivreLeMonde(supabase, { ...p, graine, anneeDuJour: aujourdhui?.year ?? null, longueurAn: yearLength(calendrier) || 365 });
  const faits = faitsDeLAbsence({ mois: p.mois, successions: monde.successions, morts: morts.length, guerres: monde.guerres, conquetes: monde.conquetes, villes: monde.villes, naissances: nes });
  return sceneApresLAbsence(p.scene, { mois: p.mois, jours, faits });
}

/** La date de mort sur la fiche (bloc `character`) : c'est elle que lisent l'âge, l'arbre et les intrigues. */
async function dater(supabase: TypedClient, p: { fiche: BlockRow; date: NonNullable<ReturnType<typeof sceneCalendarDate>>; userId: string }): Promise<void> {
  const data = { ...((p.fiche.data ?? {}) as Record<string, unknown>), death: p.date };
  const r = await updateBlockContent(supabase, { id: p.fiche.id, expectedVersion: p.fiche.version, display: p.fiche.display, data, visibilityLevel: p.fiche.visibility_level, visibilityScopeId: p.fiche.visibility_scope_id, changedBy: p.userId });
  if (!r.ok) console.error("Années d'absence : date de mort non écrite sur la fiche", p.fiche.entity_id, r.reason);
}

/**
 * Une naissance : la page de l'enfant (du même genre que celle du premier
 * parent), sa fiche avec sa naissance (ou son âge au retour, quand le
 * calendrier n'a pas de date du jour), le nom de famille du premier parent
 * quand il en a un, ses deux liens `parent_of` et une phrase publique. Rend
 * `false` si la page n'a pas pu naître.
 */
async function faireNaitre(
  supabase: TypedClient,
  p: {
    worldId: string;
    userId: string;
    naissance: { parents: [string, string]; prenom: string };
    date: ReturnType<typeof sceneCalendarDate>;
    ageAuRetour: number;
    kind: string;
    ficheParent: BlockRow | null;
    noms: ReadonlyMap<string, string>;
  }
): Promise<boolean> {
  const famille = (p.ficheParent?.data as { family_name?: unknown } | null)?.family_name;
  const nomDeFamille = typeof famille === "string" && famille.trim() ? famille.trim() : null;
  const nom = nomDeFamille ? `${p.naissance.prenom} ${nomDeFamille}` : p.naissance.prenom;
  let enfant;
  try {
    enfant = await createEntity(supabase, { worldId: p.worldId, createdBy: p.userId, name: nom, entityKind: p.kind, aliases: [] });
  } catch (err) {
    console.error("Années d'absence : la page d'un enfant n'a pas pu naître", p.naissance.parents, err);
    return false;
  }
  const data = {
    ...(defaultBlockData("character") as Record<string, unknown>),
    given_name: p.naissance.prenom,
    ...(nomDeFamille ? { family_name: nomDeFamille } : {}),
    ...(p.date ? { birth: p.date } : { age: p.ageAuRetour }),
  };
  const fiche = await createBlockWithData(supabase, { entityId: enfant.id, blockType: "character", label: "Personnage", visibilityLevel: "public", visibilityScopeId: null, createdBy: p.userId, data });
  if (!fiche.ok) console.error("Années d'absence : fiche de l'enfant non écrite", enfant.id);
  for (const parent of p.naissance.parents) {
    const lien = await addRelation(supabase, { worldId: p.worldId, sourceEntityId: parent, targetEntityId: enfant.id, relationType: "parent_of", visibilityLevel: "public", visibilityScopeId: null, createdBy: p.userId });
    if (!lien.ok) console.error("Années d'absence : lien de parenté non écrit", parent, enfant.id, lien.reason);
  }
  await ecrireSurLaPage(supabase, { entityId: enfant.id, userId: p.userId, texte: phraseDUneNaissance({ annee: p.date?.year ?? null, parents: p.naissance.parents.map((id) => p.noms.get(id) ?? "?") as [string, string] }) });
  return true;
}

/**
 * Les règnes, les guerres et les villes pendant l'absence, pour un monde né
 * d'une carte : sa fiche « Chronologie du monde » porte le monde généré (les
 * États, les villes, les routes) et la frise (les maisons, les fins de
 * règne). Un monde fait à la main n'a ni l'un ni l'autre : rien ne change,
 * rien n'est inventé. Ce qui n'a pas pu s'écrire dans la frise n'est pas
 * raconté : la narration ne dit que ce que le monde garde.
 */
async function faireVivreLeMonde(
  supabase: TypedClient,
  p: { worldId: string; userId: string; mois: number; graine: number; scene: SceneState; anneeDuJour: number | null; longueurAn: number }
): Promise<{ successions: Succession[]; guerres: GuerreRacontee[]; conquetes: { year: number; ville: string; de: string; vers: string }[]; villes: VilleRacontee[] }> {
  const rien = { successions: [], guerres: [], conquetes: [], villes: [] };
  const [fiche] = await listEntitiesByKinds(supabase, p.worldId, [WORLD_TIMELINE_KIND]);
  if (!fiche) return rien;
  const blocs = await listBlocksByTypesForEntities(supabase, [fiche.id], ["generated_world", "timeline"]);
  const blocGenere = blocs.find((b) => b.block_type === "generated_world");
  const genere = zGeneratedWorldBlockData.safeParse(blocGenere?.data);
  const blocFrise = blocs.find((b) => b.block_type === "timeline");
  const frise = zTimelineBlockData.safeParse(blocFrise?.data);
  if (!blocGenere || !genere.success || !blocFrise || !frise.success) return rien;

  const world = genere.data.world;
  const etats = world.states.map((s) => ({ id: s.id, name: s.name }));
  const depuisAnnee = p.anneeDuJour ?? world.presentYear + Math.floor((p.scene.time.day - 1) / p.longueurAn);
  const commun = { depuisAnnee, mois: p.mois, graine: p.graine, depuisJour: p.scene.time.day };
  const regnes = successionsApres({ ...commun, regnes: regnesDeLaFrise(frise.data.entries, etats), etats, maisons: frise.data.entries.map((e) => houseNameOfTitle(e.title)).filter((n): n is string => n !== null) });
  const guerres = guerresApres({ ...commun, world, finies: imposeesFinies(frise.data.entries) });

  const entrees = [...entreesDesGuerres(guerres.guerres, world), ...regnes.entrees].sort((a, b) => a.date.year - b.date.year);
  if (entrees.length > 0) {
    const ecrit = await updateBlockContent(supabase, { id: blocFrise.id, expectedVersion: blocFrise.version, display: blocFrise.display, data: { ...frise.data, entries: [...frise.data.entries, ...entrees] }, visibilityLevel: blocFrise.visibility_level, visibilityScopeId: blocFrise.visibility_scope_id, changedBy: p.userId });
    if (!ecrit.ok) {
      console.error("Années d'absence : la frise n'a pas pu s'écrire ; le monde reste tel quel", p.worldId, ecrit.reason);
      return rien;
    }
  }

  // Le monde généré : nouvelles frontières et populations. Revalidé avant l'écriture (une capitale reste à son État).
  const nouveau = zAbstractWorld.safeParse(guerres.world);
  if (!nouveau.success) {
    console.error("Années d'absence : monde généré invalide après l'absence, non écrit", p.worldId, nouveau.error.issues.slice(0, 3));
  } else {
    const ecrit = await updateBlockContent(supabase, { id: blocGenere.id, expectedVersion: blocGenere.version, display: blocGenere.display, data: { ...genere.data, world: nouveau.data }, visibilityLevel: blocGenere.visibility_level, visibilityScopeId: blocGenere.visibility_scope_id, changedBy: p.userId });
    if (!ecrit.ok) console.error("Années d'absence : monde généré non écrit", p.worldId, ecrit.reason);
  }

  const conquetes = guerres.guerres.flatMap((g) => g.conquetes);
  await mettreAJourLesVilles(supabase, { worldId: p.worldId, userId: p.userId, places: genere.data.places, factions: genere.data.factions, populations: guerres.populations, conquetes });

  const nomDEtat = (id: string) => etats.find((e) => e.id === id)?.name ?? id;
  const nomDeVille = (id: string) => world.sites.find((s) => s.id === id)?.name ?? id;
  const placees = new Set(genere.data.places.map((pl) => pl.siteId));
  return {
    successions: regnes.successions,
    guerres: guerres.guerres.map((g) => ({ nom: nomDeGuerre(g, nomDEtat), debut: g.startYear, fin: g.endYear, vainqueurs: g.vainqueurs.length ? g.vainqueurs.map(nomDEtat).join(" et ") : null })),
    conquetes: conquetes.map((c) => ({ year: c.year, ville: nomDeVille(c.siteId), de: nomDEtat(c.de), vers: nomDEtat(c.vers) })),
    // Seules les villes qu'on connaît de nom (celles qui ont leur page) se racontent.
    villes: villesQuiOntChange(guerres.populations.filter((v) => placees.has(v.siteId)).map((v) => ({ nom: nomDeVille(v.siteId), avant: v.avant, apres: v.apres }))),
  };
}

/**
 * Les villes qui ont leur page : leur bloc « Ville » prend la population
 * nouvelle, et une ville prise change de `part_of` (l'ancien État, puis le
 * nouveau, quand il a sa page de faction).
 */
async function mettreAJourLesVilles(
  supabase: TypedClient,
  p: {
    worldId: string;
    userId: string;
    places: readonly { siteId: string; entity: { id: string } }[];
    factions: readonly { stateId: string; entity: { id: string } }[];
    populations: readonly { siteId: string; avant: number; apres: number }[];
    conquetes: readonly { siteId: string; de: string; vers: string }[];
  }
): Promise<void> {
  const pageDe = new Map(p.places.map((pl) => [pl.siteId, pl.entity.id]));
  const factionDe = new Map(p.factions.map((f) => [f.stateId, f.entity.id]));
  const changees = p.populations.filter((v) => v.apres !== v.avant && pageDe.has(v.siteId));
  const blocs = await listBlocksByTypeForEntities(supabase, changees.map((v) => pageDe.get(v.siteId)!), "settlement");
  for (const v of changees) {
    const bloc = blocs.find((b) => b.entity_id === pageDe.get(v.siteId));
    const lu = zSettlementBlockData.safeParse(bloc?.data);
    if (!bloc || !lu.success) continue;
    const r = await updateBlockContent(supabase, { id: bloc.id, expectedVersion: bloc.version, display: bloc.display, data: { ...lu.data, population: v.apres }, visibilityLevel: bloc.visibility_level, visibilityScopeId: bloc.visibility_scope_id, changedBy: p.userId });
    if (!r.ok) console.error("Années d'absence : population de la ville non écrite", bloc.entity_id, r.reason);
  }

  const prises = p.conquetes.filter((c) => pageDe.has(c.siteId));
  if (prises.length === 0) return;
  const liens = await listRelationsOfTypeFromSources(supabase, { worldId: p.worldId, relationType: "part_of", sourceIds: prises.map((c) => pageDe.get(c.siteId)!) });
  for (const c of prises) {
    const ville = pageDe.get(c.siteId)!;
    const ancien = factionDe.get(c.de);
    const lien = liens.find((l) => l.source_entity_id === ville && l.target_entity_id === ancien);
    if (lien) await removeRelation(supabase, lien.id);
    const vers = factionDe.get(c.vers);
    if (!vers) continue;
    const ajout = await addRelation(supabase, { worldId: p.worldId, sourceEntityId: ville, targetEntityId: vers, relationType: "part_of", visibilityLevel: lien?.visibility_level ?? "gm", visibilityScopeId: null, createdBy: p.userId });
    if (!ajout.ok && ajout.reason !== "duplicate") console.error("Années d'absence : la ville prise n'a pas changé d'État", ville, ajout.reason);
  }
}
