import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SeededRng } from "@/src/core/dice/rng";
import { demandeLesCreatures, faiblesseQuOnRaconte, nomPropreDeLUnique, uniquesDuMonde, type UniqueDuMonde } from "@/src/core/nature/uniques";
import { blocDeLUnique, cleDUnique, cranPourLeBudget, lireLaCleDUnique, recetteAuCran } from "@/src/core/rules/creatureUnique";
import type { SceneState, UniqueConnue } from "@/src/core/rules/scene";
import { quelquUnIci } from "@/src/core/economie/comptoir";
import { villeDeLaScene } from "@/src/core/rules/scene";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import { defaultBlockDisplay } from "@/src/core/schemas/blocks/registry";
import type { StatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import type { TextBlockData } from "@/src/core/schemas/blocks/text";
import type { CreatureTiree } from "@/src/core/voyage/rencontre";
import { deNom } from "@/src/core/worldgen/history/lieuxAventure";
import { ilYA, lieuxDuResume } from "@/src/core/worldgen/history/pagesDesLieux";
import { ALENTOUR_KM, sitesWithinKm } from "@/src/core/worldgen/reveal";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { faiblesseDite, faiblesseVraie, nomDeLUnique, titreDeLUnique, vueDeLUnique } from "@/src/i18n/creatureUniqueFr";
import type { Database, Json } from "@/src/types/database";
import { listBlocksForEntity, updateBlockWithVersionCheck } from "@/src/server/repos/blocks";
import { searchEntitiesInWorld } from "@/src/server/repos/entities";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { insertImportedBlocks } from "@/src/server/repos/worldExport";
import { discoverEntity } from "@/src/server/services/discoveries";
import { createImportedEntities } from "@/src/server/services/entities";
import { lireLaCarte } from "@/src/server/services/lieuxAlentour";
import { isWorldAdmin } from "@/src/server/services/permissions";

type TypedClient = SupabaseClient<Database>;
type Carte = Pick<GeneratedWorldBlockData, "world" | "history">;

/**
 * V5-45 (`specs/creatures-uniques.md` §7 et §8) — les créatures uniques en
 * partie : on en entend parler, elles prennent la place d'une rencontre, et
 * leur mort est définitive. Leur page naît la première fois ; leur cran se fixe
 * à la première rencontre, dans la clé que la scène retient.
 */

/** Celle qu'un appelant a trouvée sur le chemin, avec les mots que la carte lui donne. */
export interface UniqueSurLeChemin {
  unique: UniqueDuMonde;
  titre: string;
  /** Sa cause, sa conduite et sa vraie faiblesse, pour le MJ. */
  origine: string;
}

const CAUSES = { magic_disaster: "d'un sortilège qui a mal tourné", cursed_place: "d'une terre maudite", power_end: "de la fin d'une puissance" } as const;
const nomDuSite = (map: Carte, siteId: string): string => map.world.sites.find((s) => s.id === siteId)?.name ?? siteId;
const nomDuLieu = (map: Carte, u: UniqueDuMonde): string | null => (u.lieuId === null ? null : (lieuxDuResume(map.history).find((l) => l.id === u.lieuId)?.name ?? null));

export function presenterLUnique(map: Carte, u: UniqueDuMonde): UniqueSurLeChemin {
  const lieu = nomDuLieu(map, u);
  return {
    unique: u,
    titre: titreDeLUnique(nomPropreDeLUnique(map.world, u), u.souche),
    origine: `Née en ${u.annee} ${CAUSES[u.cause]}, près ${deNom(nomDuSite(map, u.siteId))}. ${lieu ? `Elle garde ce lieu : ${lieu}.` : "Elle rôde la nuit dans la contrée."} ${faiblesseVraie(u.souche)}`,
  };
}

export const estVivante = (scene: Pick<SceneState, "uniques"> | null | undefined, u: Pick<UniqueDuMonde, "id">): boolean => scene?.uniques?.[u.id]?.morte === undefined;

const texte = (p: { entityId: string; label: string; contenu: string; ordre: number; visibilite: "gm" | "public"; userId: string }) => ({
  entityId: p.entityId,
  blockType: "text",
  display: defaultBlockDisplay("text", p.label) as unknown as Json,
  data: { __v: 1, dropCap: false, segments: [{ id: "unique-1", blockType: "paragraph", visibility: { level: "public", scopeId: null }, align: "left", content: [{ t: "text", v: p.contenu }] }] } satisfies TextBlockData as unknown as Json,
  displayOrder: p.ordre,
  visibilityLevel: p.visibilite,
  createdBy: p.userId,
});

/** Sa page : celle qu'un tour annulé a laissée au wiki, sinon une neuve. */
async function sonEntite(supabase: TypedClient, p: { worldId: string; callerId: string; titre: string }): Promise<string | null> {
  const laissee = (await searchEntitiesInWorld(supabase, p.worldId, p.titre)).find((e) => e.name === p.titre);
  if (laissee) return laissee.id;
  const [cree] = await createImportedEntities(supabase, { worldId: p.worldId, createdBy: p.callerId, items: [{ entityKind: "character", name: p.titre, aliases: [] }], freshWorld: false });
  return cree?.id ?? null;
}

/** Pose ses blocs, sans doubler ceux qu'un tour annulé a laissés ; sa fiche, elle, se récrit : son cran peut avoir changé. */
async function poserSesBlocs(supabase: TypedClient, entityId: string, blocs: (ReturnType<typeof texte> & { blockType: string })[]): Promise<void> {
  const cle = (b: { type: string; display: unknown }) => `${b.type}:${(b.display as { label?: string } | null)?.label ?? ""}`;
  const la = new Map((await listBlocksForEntity(supabase, entityId)).map((b) => [cle({ type: b.block_type, display: b.display }), b]));
  const neufs = blocs.filter((b) => !la.has(cle({ type: b.blockType, display: b.display })));
  const fiche = blocs.find((b) => b.blockType === "statblock");
  const ancienne = fiche && la.get(cle({ type: "statblock", display: fiche.display }));
  if (fiche && ancienne) await updateBlockWithVersionCheck(supabase, { id: ancienne.id, expectedVersion: ancienne.version, display: ancienne.display, data: fiche.data, visibilityLevel: ancienne.visibility_level, visibilityScopeId: ancienne.visibility_scope_id });
  if (neufs.length > 0) await insertImportedBlocks(supabase, neufs);
}

export interface UniquePrete {
  creature: CreatureTiree;
  connue: UniqueConnue;
  vue: string;
}

/**
 * Elle prend la place de cette rencontre, si son danger tient dans le budget du
 * lieu ; `null` : elle ne se montre pas. Déjà rencontrée, elle garde sa clé.
 */
export function choisirLUnique(scene: Pick<SceneState, "uniques"> | null, chemin: UniqueSurLeChemin, budget: number): { creature: CreatureTiree; connue: UniqueConnue | null } | null {
  const { unique, titre } = chemin;
  const connue = scene?.uniques?.[unique.id] ?? null;
  if (connue?.morte !== undefined) return null;
  const cran = cranPourLeBudget(budget);
  const cle = connue?.cle ?? (cran === null ? null : cleDUnique(recetteAuCran(unique.souche, cran)));
  const recette = cle === null ? null : lireLaCleDUnique(cle);
  if (!cle || !recette) return null;
  return { creature: { key: cle, label: titre, nom: nomDeLUnique(recette), xp: blocDeLUnique(recette).bloc.xp ?? 0 }, connue };
}

/** Sa page, avec sa fiche (au MJ), ce qu'on en voit et son origine ; déjà vue, sa page sert telle quelle. `null` : elle n'a pas pu naître. */
export async function donnerSaPage(supabase: TypedClient, p: { worldId: string; callerId: string; chemin: UniqueSurLeChemin; creature: CreatureTiree; connue: UniqueConnue | null; fiche: StatblockBlockData }): Promise<UniquePrete | null> {
  const { unique, titre, origine } = p.chemin;
  const vue = vueDeLUnique(unique.souche);
  if (p.connue?.cle) return { creature: p.creature, connue: p.connue, vue };
  const entityId = p.connue?.entityId ?? (await sonEntite(supabase, { ...p, titre }));
  if (!entityId) return null;
  await poserSesBlocs(supabase, entityId, [
    { entityId, blockType: "statblock", display: defaultBlockDisplay("statblock", "Fiche") as unknown as Json, data: p.fiche as unknown as Json, displayOrder: 0, visibilityLevel: "gm", createdBy: p.callerId },
    texte({ entityId, label: "Ce qu'on en voit", contenu: vue, ordre: 1, visibilite: "public", userId: p.callerId }),
    texte({ entityId, label: "D'où elle vient", contenu: origine, ordre: 9, visibilite: "gm", userId: p.callerId }),
  ]);
  return { creature: p.creature, connue: { entityId, villes: p.connue?.villes ?? [], cle: p.creature.key }, vue };
}

// --- Ce qu'on en dit ---------------------------------------------------------------

/** Ce que cette ville raconte d'elle : son nom et l'endroit sont vrais, sa faiblesse une fois sur trois. */
export function cequOnDitDElle(map: Carte, u: UniqueDuMonde, siteId: string): string {
  const { titre } = presenterLUnique(map, u);
  const lieu = nomDuLieu(map, u);
  const ou = lieu ? `ne quitte pas ce lieu, près ${deNom(nomDuSite(map, u.siteId))} : ${lieu}` : `rôde la nuit près ${deNom(nomDuSite(map, u.siteId))}`;
  return `${titre}, ${ou}. La créature y est apparue ${ilYA(Math.max(0, map.world.presentYear - u.annee))}. On dit qu'${faiblesseDite(u.souche, faiblesseQuOnRaconte(u, map.world.seed, siteId))}.`;
}

/**
 * Une créature des environs dont on parle ici : la plus proche dont cette ville
 * n'a encore rien dit ; `redite` : à défaut, celle qu'on connaît déjà. Sa page
 * naît la première fois, avec la version de cette ville. Rend la scène à garder.
 *
 * Coût (docs/QUOTAS.md) : la carte, en mémoire ; à la première fois, une page et un texte.
 */
async function raconterUneUnique(supabase: TypedClient, p: { worldId: string; campaignId: string; callerId: string; scene: SceneState; siteId: string; redite: boolean }): Promise<{ phrase: string; id: string; scene: SceneState } | null> {
  const map = (await lireLaCarte(supabase, p.worldId))?.map;
  if (!map || !map.world.sites.some((s) => s.id === p.siteId)) return null;
  const vivantes = uniquesDuMonde(map.world, map.history).filter((u) => estVivante(p.scene, u));
  if (vivantes.length === 0) return null;
  const route = new Map(sitesWithinKm(map.world, p.siteId, ALENTOUR_KM).map((s) => [s.siteId, s.km]));
  const proches = vivantes.filter((u) => route.has(u.siteId)).sort((a, b) => route.get(a.siteId)! - route.get(b.siteId)!);
  const dites = (u: UniqueDuMonde) => p.scene.uniques?.[u.id]?.villes ?? [];
  const u = proches.find((x) => !dites(x).includes(p.siteId)) ?? (p.redite ? proches[0] : undefined);
  if (!u) return null;
  const dit = cequOnDitDElle(map, u, p.siteId);
  const phrase = `On raconte : ${dit}`;
  if (dites(u).includes(p.siteId) || !(await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.callerId }))) return { phrase, id: u.id, scene: p.scene };
  const connue = p.scene.uniques?.[u.id];
  const entityId = connue?.entityId ?? (await sonEntite(supabase, { ...p, titre: presenterLUnique(map, u).titre }));
  if (!entityId) return { phrase, id: u.id, scene: p.scene };
  await poserSesBlocs(supabase, entityId, [texte({ entityId, label: `Ce qu'on en dit à ${nomDuSite(map, p.siteId)}`, contenu: dit, ordre: 3 + dites(u).length, visibilite: "public", userId: p.callerId })]);
  if (!connue) await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.callerId, entityId, level: "mentioned" });
  return { phrase, id: u.id, scene: { ...p.scene, uniques: { ...p.scene.uniques, [u.id]: { ...connue, entityId, villes: [...dites(u), p.siteId] } } } };
}

/** À l'auberge, à la taverne ou au marché, la chance (en pour cent) qu'on y parle d'une créature unique des environs, par endroit et par jour. */
const CHANCE_D_UN_RECIT = 25;

/** En arrivant là où l'on cause, le personnage entend parfois parler d'elle : une nouvelle du lieu, dite au tour suivant. */
export async function recitDUniqueALArrivee(supabase: TypedClient, p: { worldId: string; campaignId: string; callerId: string; scene: SceneState }): Promise<SceneState> {
  const life = p.scene.life && p.scene.life.locationId === p.scene.locationId ? p.scene.life : null;
  const siteId = villeDeLaScene(p.scene);
  if (!life || !siteId || !["inn", "tavern", "market"].includes(life.placeType)) return p.scene;
  if (new SeededRng(deriveSeed(life.settlement.seed, `creatures-du-pays:${p.scene.locationId}:${p.scene.time.day}`)).nextInt(100) >= CHANCE_D_UN_RECIT) return p.scene;
  const dit = await raconterUneUnique(supabase, { ...p, siteId, redite: false });
  return dit?.scene.life ? { ...dit.scene, life: { ...dit.scene.life, news: [...dit.scene.life.news, { id: dit.id, name: dit.phrase, change: "event" as const, told: false }] } } : p.scene;
}

/** « Une bête rôde-t-elle par ici ? » posé à quelqu'un : ce qu'on raconte, en fait établi pour le récit. */
export async function repondreSurLesCreatures(supabase: TypedClient, p: { worldId: string; campaignId: string; callerId: string; entityId: string; text: string }): Promise<{ facts: string[]; sceneARelire: boolean }> {
  const rien = { facts: [], sceneARelire: false };
  if (!demandeLesCreatures(p.text)) return rien;
  const scene = await getSceneState(supabase, p.campaignId);
  const siteId = scene ? villeDeLaScene(scene) : null;
  if (!scene || !siteId || scene.activeCombatId || !quelquUnIci(scene, p.entityId)) return rien;
  const dit = await raconterUneUnique(supabase, { ...p, scene, siteId, redite: true });
  if (!dit) return rien;
  if (dit.scene !== scene) await putSceneState(supabase, { campaignId: p.campaignId, state: dit.scene, updatedBy: p.callerId });
  return { facts: [dit.phrase], sceneARelire: true };
}

// --- Sa fin --------------------------------------------------------------------------

/** Un combat est fini : celle qui y est morte ne reviendra pas. Coût : rien sans elle ; sinon la scène, lue et écrite. */
export async function apresLeCombatDeLUnique(supabase: TypedClient, p: { campaignId: string; callerId: string; scene: SceneState; morts: ReadonlySet<string> }): Promise<string[]> {
  const tombee = (s: SceneState) => Object.entries(s.uniques ?? {}).filter(([, u]) => u.morte === undefined && p.morts.has(u.entityId));
  if (tombee(p.scene).length === 0) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  const mortes = scene ? tombee(scene) : [];
  if (!scene || mortes.length === 0) return [];
  await putSceneState(supabase, { campaignId: p.campaignId, state: { ...scene, uniques: { ...scene.uniques, ...Object.fromEntries(mortes.map(([id, u]) => [id, { ...u, morte: scene.time.day }])) } }, updatedBy: p.callerId });
  return ["Il n'y avait qu'une créature comme celle-là au monde : elle ne reviendra pas."];
}
