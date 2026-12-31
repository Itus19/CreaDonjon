import "server-only";
import { terreDuSite } from "@/src/core/nature/terreDuSite";
import { uniquesDuMonde } from "@/src/core/nature/uniques";
import { traceDeLUnique } from "@/src/i18n/creatureUniqueFr";
import { presenterLUnique } from "@/src/server/services/uniquesEnJeu";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { SeededRng } from "@/src/core/dice/rng";
import { quelquUnIci } from "@/src/core/economie/comptoir";
import { normalizeForMatching } from "@/src/core/linker/normalize";
import { villeDeLaScene, type SceneState } from "@/src/core/rules/scene";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import { zInfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import { zInventoryBlockData, type InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { defaultBlockDisplay } from "@/src/core/schemas/blocks/registry";
import { zTimelineBlockData } from "@/src/core/schemas/blocks/timeline";
import { BIOME_TERRAIN } from "@/src/core/voyage/terrain";
import { blocHistoire, TITRE_HISTOIRE } from "@/src/core/worldgen/history/histoire";
import { lireLInscription } from "@/src/core/rules/inscriptions";
import type { LangueEcrite } from "@/src/core/rules/etudesEtat";
import { lesLanguesComptent } from "@/src/core/worldgen/parlers";
import { ETUDES_FR } from "@/src/i18n/etudesFr";
import type { Artefact } from "@/src/core/worldgen/history/artefacts";
import type { LieuDAventure } from "@/src/core/worldgen/history/lieuxAventure";
import {
  ETIQUETTE_DU_LIEU, avecUnePhrase, blocDeLaRumeur, blocDeLaVue, blocDesPieces, blocDesRestes, blocDuPiege, ceQuOnEnDit, contenuDuLieu, creaturesDuLieu, demandeLesLieux, histoireDuLieu, infoboxDuLieu,
  lieuxDuResume, prendDansLeLieu, prendTout,
} from "@/src/core/worldgen/history/pagesDesLieux";
import { aReconnaitre } from "@/src/core/rules/identification";
import { ligneAssemblee } from "@/src/core/worldgen/history/artefactsAssembles";
import { formeDeJeu, ligneEtSecret, natureDe } from "@/src/core/worldgen/history/natureDesArtefacts";
import { avecLaMainDuMj } from "@/src/core/worldgen/history/donjons/mainDuMj";
import { aDesEnigmes, legendeDuLieu } from "@/src/i18n/enigmesFr";
import { ALENTOUR_KM, lieuxNommes, sitesWithinKm } from "@/src/core/worldgen/reveal";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { listBlocksByTypeForEntities, listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { deleteItemSecrets, upsertItemSecret } from "@/src/server/repos/inventoryItemSecrets";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { insertImportedBlocks } from "@/src/server/repos/worldExport";
import { artefactDeLaLigne, blocsDesArtefacts, raretesDuRuleset } from "@/src/server/services/artefactsJouables";
import { retenirSurLaCarte } from "@/src/server/services/carteDuMonde";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";
import { discoverEntity } from "@/src/server/services/discoveries";
import { faireSurgirLaRencontre, type RencontreSurgie } from "@/src/server/services/embuscade";
import { createImportedEntities } from "@/src/server/services/entities";
import { nameInventoryItems, revealFacets } from "@/src/server/services/facetDiscoveries";
import { applyTrade, rangerUneLigne } from "@/src/server/services/inventoryActions";
import { lireLaCarte } from "@/src/server/services/lieuxAlentour";
import { fichesDeLaPartie } from "@/src/server/services/menaces";
import { preuveDuLieu } from "@/src/server/services/pagesDesRecits";
import { poserUnCorps } from "@/src/server/services/corpsDuCombat";
import { mortDuLieu } from "@/src/core/plume/anatomie";
import { isWorldAdmin } from "@/src/server/services/permissions";

type TypedClient = SupabaseClient<Database>;
type Carte = NonNullable<Awaited<ReturnType<typeof lireLaCarte>>>;
type Bloc = Parameters<typeof insertImportedBlocks>[1][number];

/**
 * V4-43 (spec `histoire-du-monde.md` §19) — les lieux d'aventure en partie :
 * on en entend parler (leur page naît, avec ce qu'on en dit), on y va par la
 * route (`voyage.ts`), et ce qu'on y trouve naît quand on y entre la première
 * fois. Tout vient de l'histoire du monde ; l'IA n'invente rien (règle 8).
 *
 * Coût (docs/QUOTAS.md) : rien dans un monde sans histoire ou sans lieu. Une
 * rumeur lit la carte (deux lectures) et, la première fois, crée une page et
 * ses blocs en une écriture, puis met la carte à jour. Changer de lieu lit un
 * bloc de la page d'arrivée ; le reste ne se lit qu'à la première entrée.
 */

export const bloc = (p: { entityId: string; type: string; label: string; data: unknown; ordre: number; visibilite: "gm" | "public"; userId: string }): Bloc => ({
  entityId: p.entityId,
  blockType: p.type,
  display: defaultBlockDisplay(p.type as Parameters<typeof defaultBlockDisplay>[0], p.label) as unknown as Json,
  data: p.data as Json,
  displayOrder: p.ordre,
  visibilityLevel: p.visibilite,
  createdBy: p.userId,
});

export const pageConnue = (map: GeneratedWorldBlockData, lieu: LieuDAventure): string | null => map.placePages?.find((x) => x.placeId === lieu.id)?.entity.id ?? null;

/** La carte retient la page du lieu (et, pour une ville morte, sa page de ruine). */
function retenirLaPage(supabase: TypedClient, p: { carte: Carte; lieu: LieuDAventure; entityId: string; userId: string }): Promise<boolean> {
  const entity = { kind: "entity" as const, id: p.entityId };
  const ruine = p.lieu.ruinSiteId;
  return retenirSurLaCarte(supabase, {
    carte: p.carte,
    userId: p.userId,
    deja: (map) => pageConnue(map, p.lieu) !== null,
    changer: (map) => ({
      ...map,
      placePages: [...(map.placePages ?? []), { placeId: p.lieu.id, entity }],
      ...(ruine !== null && !map.ruinPages?.some((r) => r.siteId === ruine) ? { ruinPages: [...(map.ruinPages ?? []), { siteId: ruine, entity }] } : {}),
    }),
  });
}

/** Le nom de la ville d'où l'on va au lieu. */
const villeDuLieu = (map: GeneratedWorldBlockData, lieu: LieuDAventure): string => map.world.sites.find((s) => s.id === lieu.anchorSiteId)?.name ?? lieu.anchorSiteId;

/**
 * Le lieu naît au wiki : sa page (celle de la ruine si elle existe déjà), son
 * infobox et son histoire réservées au MJ, et ce qu'on en dit, lisible.
 */
async function faireNaitreLeLieu(supabase: TypedClient, p: { worldId: string; userId: string; carte: Carte; lieu: LieuDAventure }): Promise<string | null> {
  const { map } = p.carte;
  const resume = map.history;
  if (!resume) return null;
  const ruine = p.lieu.ruinSiteId === null ? undefined : map.ruinPages?.find((r) => r.siteId === p.lieu.ruinSiteId)?.entity.id;
  let entityId = ruine;
  if (!entityId) {
    const [cree] = await createImportedEntities(supabase, { worldId: p.worldId, createdBy: p.userId, items: [{ entityKind: "location", name: p.lieu.name, aliases: [] }], freshWorld: false });
    entityId = cree?.id;
  }
  if (!entityId) return null;
  const [frise] = await listBlocksByTypeForEntities(supabase, [p.carte.timelineId], "timeline");
  const lue = frise ? zTimelineBlockData.safeParse(frise.data) : null;
  if (lue && !lue.success) console.error("Frise du monde illisible pour un lieu d'aventure", p.worldId, lue.error.issues);
  const contenu = contenuDuLieu(p.lieu, map.world, resume);
  const ville = villeDuLieu(map, p.lieu);
  const commun = { entityId, userId: p.userId };
  await insertImportedBlocks(supabase, [
    bloc({ ...commun, type: "infobox", label: ETIQUETTE_DU_LIEU, data: infoboxDuLieu(p.lieu, contenu, ville), ordre: 0, visibilite: "gm" }),
    bloc({ ...commun, type: "text", label: "Ce qu'on en dit", data: blocDeLaRumeur(ceQuOnEnDit(p.lieu, contenu, { world: map.world, resume, ville })), ordre: 3, visibilite: "public" }),
    bloc({ ...commun, type: "text", label: ruine ? "Ce qui y est resté" : TITRE_HISTOIRE, data: blocHistoire(histoireDuLieu(p.lieu, contenu, lue?.success ? lue.data.entries : [], resume.presentYear)), ordre: 6, visibilite: "gm" }),
  ]);
  if (!(await retenirLaPage(supabase, { carte: p.carte, lieu: p.lieu, entityId, userId: p.userId }))) console.error("La carte n'a pas retenu la page d'un lieu d'aventure", p.worldId, p.lieu.id);
  return entityId;
}

/** Le personnage entend parler d'un lieu : sa page naît la première fois, et entre dans ce qu'il connaît. Rend sa page ; `null` : il n'en a pas. */
export async function faireConnaitreLeLieu(supabase: TypedClient, p: { worldId: string; campaignId: string; userId: string; carte: Carte; lieu: LieuDAventure }): Promise<string | null> {
  const connue = pageConnue(p.carte.map, p.lieu);
  if (connue || !(await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.userId }))) return connue;
  const page = await faireNaitreLeLieu(supabase, p);
  if (page) await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.userId, entityId: page, level: "mentioned" });
  return page;
}

/**
 * Un lieu des environs dont on parle dans cette ville : celui que la phrase
 * nomme, sinon le plus proche dont le personnage ne sait rien, sinon l'un de
 * ceux qu'il connaît. Rend ce qu'on en dit, et fait naître sa page.
 */
async function raconterUnLieu(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; userId: string; siteId: string; jour: number; texte: string | null }
): Promise<{ phrase: string; id: string } | null> {
  const carte = await lireLaCarte(supabase, p.worldId);
  const resume = carte?.map.history;
  if (!carte || !resume?.places?.length || !carte.map.world.sites.some((s) => s.id === p.siteId)) return null;
  const route = new Map(sitesWithinKm(carte.map.world, p.siteId, ALENTOUR_KM).map((s) => [s.siteId, s.km]));
  const proches = lieuxDuResume(resume)
    .flatMap((lieu) => {
      const km = route.get(lieu.anchorSiteId);
      return km === undefined ? [] : [{ lieu, km: km + lieu.km }];
    })
    .sort((a, b) => a.km - b.km || (a.lieu.id < b.lieu.id ? -1 : 1));
  if (proches.length === 0) return null;
  const nomme = p.texte === null ? undefined : lieuxNommes(p.texte, proches.map((x) => ({ siteId: x.lieu.id, name: x.lieu.name })))[0];
  const neufs = proches.filter((x) => !pageConnue(carte.map, x.lieu));
  const connu = new SeededRng(deriveSeed(carte.map.world.seed, "lieu-redit", p.siteId, p.jour)).nextInt(proches.length);
  // Sans question, une rumeur n'apporte que du neuf.
  const lieu = proches.find((x) => x.lieu.id === nomme?.siteId)?.lieu ?? neufs[0]?.lieu ?? (p.texte === null ? undefined : proches[connu]!.lieu);
  if (!lieu) return null;
  await faireConnaitreLeLieu(supabase, { ...p, carte, lieu });
  const dit = ceQuOnEnDit(lieu, contenuDuLieu(lieu, carte.map.world, resume), { world: carte.map.world, resume, ville: villeDuLieu(carte.map, lieu) });
  const page = pageConnue(carte.map, lieu);
  const legende = aDesEnigmes(carte.map.world) ? legendeDuLieu(page ? avecLaMainDuMj(lieu, await listBlocksByTypesForEntities(supabase, [page], ["dungeon"])) : lieu, { world: carte.map.world, resume }) : null;
  return { phrase: `On raconte : ${dit.texte}${legende ? ` ${legende}` : ""}`, id: lieu.id };
}

/** V4-345 — ce qu'une chronique ancienne dit d'un lieu des environs de cette ville, dont le personnage ne savait rien ; `null` : il n'y en a pas. */
export async function lieuDUneChronique(supabase: TypedClient, p: { worldId: string; campaignId: string; callerId: string; siteId: string; jour: number }): Promise<string | null> {
  return (await raconterUnLieu(supabase, { worldId: p.worldId, campaignId: p.campaignId, userId: p.callerId, siteId: p.siteId, jour: p.jour, texte: null }))?.phrase.replace(/^On raconte : /, "") ?? null;
}

/** À l'auberge, à la taverne ou au marché, la chance (en pour cent) qu'on parle d'un lieu des environs, tirée une fois par endroit et par jour. */
const CHANCE_D_UNE_HISTOIRE = 40;

/** En arrivant dans une auberge, une taverne ou un marché, le personnage entend parfois parler d'un lieu : une nouvelle du lieu, dite au tour suivant. */
export async function histoireDeLieuALArrivee(supabase: TypedClient, p: { worldId: string; campaignId: string; callerId: string; scene: SceneState }): Promise<SceneState> {
  const { scene } = p;
  const life = scene.life && scene.life.locationId === scene.locationId ? scene.life : null;
  const siteId = villeDeLaScene(scene);
  if (!life || !siteId || !["inn", "tavern", "market"].includes(life.placeType)) return scene;
  const jour = scene.time.day;
  if (new SeededRng(deriveSeed(life.settlement.seed, `histoires-du-pays:${scene.locationId}:${jour}`)).nextInt(100) >= CHANCE_D_UNE_HISTOIRE) return scene;
  const dit = await raconterUnLieu(supabase, { worldId: p.worldId, campaignId: p.campaignId, userId: p.callerId, siteId, jour, texte: null });
  if (!dit) return scene;
  return { ...scene, life: { ...life, news: [...life.news, { id: dit.id, name: dit.phrase, change: "event" as const, told: false }] } };
}

/** « Y a-t-il des ruines par ici ? » posé à quelqu'un : ce qu'on raconte, en fait établi pour le récit. */
export async function repondreSurLesLieux(supabase: TypedClient, p: { worldId: string; campaignId: string; callerId: string; entityId: string; text: string }): Promise<{ facts: string[]; sceneARelire: boolean }> {
  if (!demandeLesLieux(p.text)) return { facts: [], sceneARelire: false };
  const scene = await getSceneState(supabase, p.campaignId);
  const siteId = scene ? villeDeLaScene(scene) : null;
  if (!scene || !siteId || scene.activeCombatId || !quelquUnIci(scene, p.entityId)) return { facts: [], sceneARelire: false };
  const dit = await raconterUnLieu(supabase, { worldId: p.worldId, campaignId: p.campaignId, userId: p.callerId, siteId, jour: scene.time.day, texte: p.text });
  return dit ? { facts: [dit.phrase], sceneARelire: true } : { facts: [], sceneARelire: false };
}

export const RIEN: RencontreSurgie = { faits: [], creatures: [], noms: [], combat: false };

/** La page est-elle celle d'un lieu d'aventure ? Lu sur son infobox. */
export function estUnLieu(blocs: readonly { block_type: string; data: unknown }[]): boolean {
  return blocs.some((b) => {
    if (b.block_type !== "infobox") return false;
    const lu = zInfoboxBlockData.safeParse(b.data);
    return lu.success && lu.data.entries.some((e) => e.label === ETIQUETTE_DU_LIEU);
  });
}

/**
 * Le personnage entre dans un lieu d'aventure. La première fois, ce qu'on y
 * voit, ses pièces, ce qui y est caché et son piège (à la tranche de son
 * niveau) naissent, puis ce qui l'occupe surgit. Ensuite, rien : le lieu est
 * tel qu'on l'a laissé.
 */
export async function entrerDansLeLieu(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; callerId: string; pcEntityId: string; locale: Locale; pcLevel: number; perceptionPassive: number; locationId: string; /** V4-383 : lit-il cette langue ? */ saitLire: (l: LangueEcrite) => boolean }
): Promise<RencontreSurgie> {
  const blocs = await listBlocksByTypesForEntities(supabase, [p.locationId], ["infobox", "rooms"]);
  if (!estUnLieu(blocs) || blocs.some((b) => b.block_type === "rooms")) return RIEN;
  if (!(await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.callerId }))) return RIEN;
  const carte = await lireLaCarte(supabase, p.worldId);
  const resume = carte?.map.history;
  const lieu = carte && lieuxDuResume(resume).find((l) => pageConnue(carte.map, l) === p.locationId);
  if (!carte || !resume || !lieu) return RIEN;

  const contenu = contenuDuLieu(lieu, carte.map.world, resume);
  // V5-45 : le lieu qu'une créature unique garde porte ses traces ; on les lit avant de la voir.
  const gardienne = uniquesDuMonde(carte.map.world, resume).find((u) => u.lieuId === lieu.id) ?? null;
  const trace = gardienne ? traceDeLUnique(gardienne.souche) : null;
  const vueDuLieu = blocDeLaVue(lieu, contenu);
  const piege = blocDuPiege(contenu, p.pcLevel);
  const artefacts = new Map((carte.map.artefactPages ?? []).map((a) => [a.artefactId, a.entity.id]));
  const commun = { entityId: p.locationId, userId: p.callerId };
  await insertImportedBlocks(supabase, [
    bloc({ ...commun, type: "text", label: "Ce qu'on y voit", data: trace ? avecUnePhrase(vueDuLieu, trace) : vueDuLieu, ordre: 1, visibilite: "public" }),
    bloc({ ...commun, type: "rooms", label: "Pièces", data: blocDesPieces(contenu), ordre: 2, visibilite: "public" }),
    bloc({ ...commun, type: "inventory", label: "Ce qui y est caché", data: blocDesRestes(contenu, artefacts), ordre: 7, visibilite: "gm" }),
    ...(piege ? [bloc({ ...commun, type: "traps", label: "Pièges", data: piege, ordre: 8, visibilite: "gm" })] : []),
  ]);
  // V4-45 — ce qui reste sur place tranche entre les versions du fait qui a vidé le lieu.
  // V4-383 : elles sont écrites ; qui n'en lit pas la langue n'apprend qu'elle.
  const vue = lireLInscription({ langue: lesLanguesComptent(carte.map.world) ? contenu.inscriptions : null, dit: lieu }, p.saitLire);
  const preuve = vue.lue ? await preuveDuLieu(supabase, { worldId: p.worldId, campaignId: p.campaignId, userId: p.callerId, carte, lieu }) : [ETUDES_FR.inscriptionIllisible(vue.langue)];
  const constats = [...preuve, ...(trace ? [trace] : [])];
  const vide: RencontreSurgie = { ...RIEN, faits: constats };
  // Elle garde un lieu même là où plus rien d'autre ne vit ; trop forte pour qui entre, elle ne se montre pas.
  const seule = gardienne !== null && contenu.occupant === "personne";
  if (contenu.occupant === "personne" && !seule) return vide;

  const fiches = contenu.occupant === "brigands" ? [] : creaturesDuLieu(seule ? "monstres" : contenu.occupant, p.pcLevel, await fichesDeLaPartie(supabase, p.campaignId));
  if (contenu.occupant !== "brigands" && fiches.length === 0) return vide;
  const biome = carte.map.world.sites.find((s) => s.id === lieu.anchorSiteId)?.settlement.biome;
  const surgie = await faireSurgirLaRencontre(supabase, {
    ...p,
    genre: contenu.occupant === "brigands" ? "brigands" : "menace",
    lieu: fiches.map((c) => ({ key: c.key, xp: c.xp, nom: c.name })),
    terrain: biome ? BIOME_TERRAIN[biome] : "hill",
    danger: "normal",
    seed: deriveSeed(carte.map.world.seed, "occupants", lieu.id),
    attaque: true,
    ...(gardienne ? { unique: { ...presenterLUnique(carte.map, gardienne), ...(seule ? { seule } : {}) } } : {}),
    // V5-46 : un lieu tenu depuis des siècles a ses anciens.
    naissance: { terre: { ...terreDuSite(carte.map, lieu.anchorSiteId), depuis: Math.max(0, carte.map.world.presentYear - lieu.year) } },
  });
  // V4-390 : ce qui tient le lieu y a parfois laissé un mort.
  try {
    await poserUnCorps(supabase, p, (jour) => mortDuLieu({ graine: carte.map.world.seed, lieuId: lieu.id, occupant: contenu.occupant, locationId: p.locationId, jour }));
  } catch (e) {
    // Le lieu est ouvert et son occupant a surgi : il y manquera seulement un corps à décrire.
    console.error("Mort du lieu non posé", lieu.id, e);
  }
  return { ...surgie, faits: [...constats, ...surgie.faits] };
}

/**
 * « Je prends le livre », « j'emporte tout » : ce que le personnage a trouvé
 * caché dans un lieu d'aventure entre dans son sac. Ce qu'il n'a pas trouvé
 * n'est jamais nommé. La prise est une facette liée au tour (`taken:<id>`) :
 * « Annuler ce tour » la retire, avec le sac.
 *
 * Coût : rien sans verbe de prise ; sinon la scène et les blocs du lieu.
 */
export async function prendreCeQuOnATrouve(
  supabase: TypedClient,
  p: { world: { id: string; slug: string }; campaignId: string; callerId: string; entityId: string; eventId: string; locale: Locale; text: string }
): Promise<string[]> {
  if (!prendDansLeLieu(p.text)) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene?.locationId || scene.activeCombatId) return [];
  const blocs = await listBlocksByTypesForEntities(supabase, [scene.locationId], ["infobox", "inventory"]);
  const cache = blocs.find((b) => b.block_type === "inventory");
  const lu = cache ? zInventoryBlockData.safeParse(cache.data) : null;
  if (!lu?.success || !estUnLieu(blocs)) return [];
  const connues = (await listFacetDiscoveries(supabase, { campaignId: p.campaignId, entityIds: [scene.locationId], userId: p.callerId })).get(scene.locationId) ?? new Set<string>();
  const trouves = lu.data.items.filter((i) => connues.has(`item:${i.id}`) && !connues.has(`taken:${i.id}`));
  if (trouves.length === 0) return [];
  const nommes = await nameInventoryItems(supabase, { world: p.world, locale: p.locale, items: trouves.map((i) => ({ id: i.id, qty: i.qty, ...("ref" in i ? { ref: i.ref, ...(i.made ? { made: i.made } : {}), ...(i.identified !== undefined ? { identified: i.identified } : {}) } : { label: i.label }), ...(i.artefact ? { artefact: i.artefact } : {}) })) });
  const phrase = ` ${normalizeForMatching(p.text)} `;
  const pris = prendTout(p.text) ? nommes : nommes.filter((n) => motsDuNom(n.name).some((m) => phrase.includes(` ${m} `)));
  if (pris.length === 0) return [];
  // V4-51 — un artefact entre dans le sac avec son nom, sa page et son secret ; le reste, par l'échange ordinaire.
  const demandes = trouves.filter((i) => pris.some((n) => n.id === i.id));
  const carte = demandes.some((i) => i.id.startsWith("artefact-")) ? await lireLaCarte(supabase, p.world.id) : null;
  const ids = new Set<string>();
  const ordinaires: typeof demandes = [];
  for (const i of demandes) {
    // V4-345 — un livre ancien garde sa langue et le lieu où il dormait : il ne passe pas par l'échange ordinaire.
    if (i.book) {
      const range = await rangerUneLigne(supabase, { entityId: p.entityId, ligne: { id: crypto.randomUUID(), qty: 1, label: "label" in i ? i.label : "Livre ancien", book: i.book }, actorUserId: p.callerId, provenance: { locationId: scene.locationId, jour: scene.time.day } });
      if ("error" in range) console.error("Livre ancien non rangé dans le sac", p.entityId, range.error);
      else ids.add(i.id);
      continue;
    }
    const artefact = carte && artefactDeLaLigne(i, carte.map);
    if (!artefact) ordinaires.push(i);
    else if (await prendreLArtefact(supabase, { ...p, worldId: p.world.id, carte, artefact, provenance: { locationId: scene.locationId, jour: scene.time.day } })) ids.add(i.id);
  }
  if (ordinaires.length > 0 && (await rangerLesTrouvailles(supabase, { ...p, items: ordinaires, provenance: { locationId: scene.locationId, jour: scene.time.day } }))) ordinaires.forEach((i) => ids.add(i.id));
  if (ids.size === 0) return [];
  await revealFacets(supabase, { campaignId: p.campaignId, entityId: scene.locationId, facets: [...ids].map((id) => `taken:${id}`), userId: p.callerId, sourceEventId: p.eventId });
  return [`Le personnage prend : ${pris.filter((n) => ids.has(n.id)).map((n) => n.name).join(", ")}.`];
}

type Prise = { campaignId: string; callerId: string; entityId: string; provenance: { locationId: string; jour: number } };

/** Les restes ordinaires entrent dans le sac, un objet assemblé avec sa recette. `false` : rien n'est écrit. */
async function rangerLesTrouvailles(supabase: TypedClient, p: Prise & { items: readonly InventoryItem[] }): Promise<boolean> {
  const systeme = await readCurrencySystemForEntity(supabase, { entityId: p.entityId, campaignId: p.campaignId });
  const recu = await applyTrade(supabase, {
    entityId: p.entityId,
    trade: { give: [], receive: p.items.map((i) => ({ kind: "item" as const, item: "ref" in i ? { ref: i.ref } : { label: i.label }, qty: i.qty })) },
    actorUserId: p.callerId,
    system: systeme,
    provenance: p.provenance,
  });
  if ("error" in recu || ("status" in recu && recu.status === "short")) {
    console.error("Trouvaille non rangée dans le sac", p.entityId, recu);
    return false;
  }
  return true;
}

/**
 * V4-51 — un artefact pris : sa page naît si elle manque (avec ce qu'on en dit), entre dans ce que le personnage
 * connaît, et l'objet entre dans son sac. Ce qu'il est reste à découvrir (V4-95) : le secret s'écrit avant la ligne,
 * pour qu'aucune ligne inconnue ne reste sans lui.
 */
async function prendreLArtefact(supabase: TypedClient, p: Prise & { worldId: string; carte: Carte; artefact: Artefact }): Promise<boolean> {
  const { map } = p.carte;
  const resume = map.history;
  if (!resume || !(await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.callerId }))) return false;
  const page = map.artefactPages?.find((x) => x.artefactId === p.artefact.id)?.entity.id ?? (await faireNaitreLArtefact(supabase, p));
  const nature = natureDe(p.artefact, map.world.seed, resume);
  const id = crypto.randomUUID();
  // V4-411 : au réglage `assembled`, un artefact composé dans le fonds ; ce qu'il a de magique se reconnaît sur la ligne même.
  const composer = (): ReturnType<typeof ligneEtSecret> => {
    const ville = map.places.find((x) => x.siteId === p.artefact.siteId)?.entity.id;
    const l = ligneAssemblee(p.artefact, { id, page, origine: ville ? `town:${ville}@${p.artefact.year}` : null, seed: map.world.seed, histoire: resume });
    return { ligne: l, secret: "ref" in l ? { ref: l.ref } : { label: l.label } };
  };
  const { ligne, secret } = map.world.butin === "assembled" ? composer() : ligneEtSecret(p.artefact, formeDeJeu(p.artefact, nature, map.world.seed, await raretesDuRuleset(supabase, p.worldId, [p.artefact])), { id, page });
  // Un objet composé qui a de la magie n'a rien à ranger à part ; un objet sans magie garde son secret, comme les autres.
  if (!aReconnaitre(ligne.made)) await upsertItemSecret(supabase, { entityId: p.entityId, itemId: ligne.id, secret: secret as unknown as Json });
  const range = await rangerUneLigne(supabase, { entityId: p.entityId, ligne, actorUserId: p.callerId, provenance: p.provenance });
  if ("error" in range) {
    console.error("Artefact non rangé dans le sac", p.entityId, p.artefact.id, range.error);
    await deleteItemSecrets(supabase, p.entityId, [ligne.id]);
    return false;
  }
  if (page) await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.callerId, entityId: page, level: "known" });
  return true;
}

/** La page d'un artefact qui n'en a pas encore, retenue par la carte ; deux artefacts pris d'un coup s'y ajoutent l'un après l'autre. */
async function faireNaitreLArtefact(supabase: TypedClient, p: { worldId: string; callerId: string; carte: Carte; artefact: Artefact }): Promise<string | null> {
  const [cree] = await createImportedEntities(supabase, { worldId: p.worldId, createdBy: p.callerId, items: [{ entityKind: "item", name: p.artefact.name, aliases: [] }], freshWorld: false });
  if (!cree) return null;
  await insertImportedBlocks(supabase, await blocsDesArtefacts(supabase, { worldId: p.worldId, userId: p.callerId, map: p.carte.map, nes: [{ artefact: p.artefact, entityId: cree.id }] }));
  const retenue = await retenirSurLaCarte(supabase, {
    carte: p.carte,
    userId: p.callerId,
    deja: (map) => map.artefactPages?.some((x) => x.artefactId === p.artefact.id) ?? false,
    changer: (map) => ({ ...map, artefactPages: [...(map.artefactPages ?? []), { artefactId: p.artefact.id, entity: { kind: "entity" as const, id: cree.id } }] }),
  });
  if (!retenue) console.error("La carte n'a pas retenu la page d'un artefact", p.worldId, p.artefact.id);
  return cree.id;
}

/** Les mots d'un nom d'objet qui suffisent à le désigner. */
function motsDuNom(nom: string): string[] {
  return normalizeForMatching(nom).split(/[^a-z]+/).filter((m) => m.length >= 4);
}
