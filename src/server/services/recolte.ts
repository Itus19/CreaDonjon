import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { placeChain } from "@/src/core/entity-tree/placeChain";
import { PLANTS } from "@/src/core/nature/catalogue";
import { ditLaNature, gesteDeRecolte, viseeDeRecolte, type Visee } from "@/src/core/nature/lexique";
import type { PrelevementGarde } from "@/src/core/nature/memoire";
import { nomsDeLEspece } from "@/src/core/nature/nomDuMonde";
import { nomVu, phraseDeRecolte, portionEnLivres, recolter, reliefDuTerrain, terrainDeLaContree, type Trouvaille } from "@/src/core/nature/recolte";
import { contreeDuSite, dateDeNature, noterUnPrelevement, pressionDeLaContree, prisesDuJour, type Contree } from "@/src/core/nature/reserve";
import { pieceCourante, villeDeLaScene, type SceneState } from "@/src/core/rules/scene";
import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";
import {
  DEFAULT_PLACE_FINDS_BLOCK_DATA, noterDesTrouvailles, noterUnLieu, zPlaceFindsBlockData, zSpeciesBlockData, type PlaceFind, type SpeciesBlockData,
} from "@/src/core/schemas/blocks/nature";
import { apportDeCueillette } from "@/src/core/voyage/cueillette";
import type { Voyage } from "@/src/core/voyage/etat";
import { TERRAIN_RULES } from "@/src/core/voyage/terrain";
import { DEFAULT_WORLD_CLIMATE } from "@/src/core/weather/climate";
import { exposureHere } from "@/src/core/weather/perceived";
import type { WeatherContext } from "@/src/core/weather/sceneWeather";
import type { Biome } from "@/src/core/worldgen/biomes";
import type { WorldSite } from "@/src/core/worldgen/world";
import { listBlocksByTypeForEntities, listBlocksOfTypeForWorld } from "@/src/server/repos/blocks";
import { getCampaignTableSettingsRaw } from "@/src/server/repos/campaigns";
import { getEntityById } from "@/src/server/repos/entities";
import { upsertItemSecret } from "@/src/server/repos/inventoryItemSecrets";
import { listPartOfRelationsForWorld } from "@/src/server/repos/relations";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { dateDuJour } from "@/src/server/services/comptoir";
import { discoverEntity } from "@/src/server/services/discoveries";
import { createEntity } from "@/src/server/services/entities";
import { marchesDe } from "@/src/server/services/marche";
import { serverRng } from "@/src/server/services/rng";
import { modifierLeSac } from "@/src/server/services/sacEcriture";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-76 (specs/faune-et-flore.md §4.4, §5) — cueillir, chasser au collet,
 * pêcher, ramasser du bois en solo. Le moteur (`src/core/nature/recolte.ts`)
 * décide de l'espèce et de la quantité ; ici, on lit le pays, on lance les dés
 * (règle 8), on remplit le sac et on écrit les pages.
 *
 * Coût (docs/QUOTAS.md) : rien tant que la phrase ne cherche rien dans la
 * nature. Une heure de recherche : la version de la carte du monde (gardée en
 * mémoire), les réglages, et hors d'un voyage les lieux parents. Une réussite :
 * le sac (une lecture, une écriture), les pages d'espèces du monde et les
 * trouvailles du lieu (deux lectures), une à trois écritures ; la première
 * fois qu'une espèce est reconnue, sa page naît (fiche, bloc, découverte).
 */

export interface RecolteDuTour {
  /** `null` : la phrase cherchait là où il n'y a rien à cueillir ; le temps n'est pas compté. */
  heure: {
    visee: Visee;
    total: number;
    eauL: number;
    trouvailles: (Trouvaille & { nom: string })[];
    prelevements: PrelevementGarde[] | null;
  } | null;
  fait: string;
}

const PAS_ICI = "Ici, il n'y a rien à cueillir ni à pêcher : il faut d'abord sortir dans la nature.";

/** Le site de la carte dont dépend l'endroit : le bout le plus proche du tronçon, sinon la ville dont le lieu dépend, sinon la dernière ville où l'on est passé. */
function siteLePlusProche(voyage: Voyage): string {
  const t = voyage.troncons[voyage.index]!;
  return voyage.kmFaits < t.km / 2 ? t.from : t.to;
}

/** Sans carte du monde : le pays que dit déjà la météo du lieu. */
function contreeDuCiel(id: string, contexte: WeatherContext, relief: Contree["relief"]): Contree {
  return { id, biome: (contexte.biome as Biome | null) ?? DEFAULT_WORLD_CLIMATE.biome, relief, population: 0, climat: contexte.climate, graineMeteo: contexte.seed, perteDeLAnnee: 0 };
}

export async function tenterUneRecolte(
  supabase: TypedClient,
  p: {
    scene: SceneState;
    texte: string;
    worldId: string;
    campaignId: string;
    /** La météo du lieu, déjà lue pour les dangers du milieu. */
    contexte: WeatherContext;
    /** Le nom du lieu et de la pièce, lus avec elle. */
    motsDuLieu: string;
    jetDeSurvie: () => number;
    modSagesse: number;
  }
): Promise<RecolteDuTour | null> {
  const visee = viseeDeRecolte(p.texte);
  if (!visee || p.scene.activeCombatId) return null;
  const troncon = p.scene.voyage?.troncons[p.scene.voyage.index];
  if (troncon?.kind === "sea") return null;
  const geste = gesteDeRecolte(p.texte);
  const refus: RecolteDuTour | null = geste ? { heure: null, fait: PAS_ICI } : null;
  const dehors = p.scene.voyage !== undefined || exposureHere({ roomBlocks: p.contexte.roomBlocks, roomName: pieceCourante(p.scene), buildingHint: p.contexte.buildingHint }) !== "indoor";
  // La phrase qui sort du lieu suffit : « je vais dans les bois cueillir des baies », depuis la ville.
  const sortParLaPhrase = ditLaNature(p.texte);
  if (!dehors && !sortParLaPhrase) return refus;

  const [marches, reglagesBruts, liens] = await Promise.all([
    marchesDe(supabase, p.worldId),
    getCampaignTableSettingsRaw(supabase, p.campaignId),
    troncon ? Promise.resolve([]) : listPartOfRelationsForWorld(supabase, p.worldId),
  ]);
  if (!troncon && !sortParLaPhrase) {
    // En ville : la page d'une ville, une de ses rues, un de ses bâtiments, ou un lieu qui en dépend sans être un lieu de nature.
    const vie = p.scene.life && p.scene.life.locationId === p.scene.locationId;
    const pageDeVille = marches?.siteDeLaPage.has(p.scene.locationId) === true;
    if (pageDeVille || vie || p.scene.street || (p.contexte.biome !== null && !ditLaNature(p.motsDuLieu))) return refus;
  }

  const reglages = parseTableSettings(reglagesBruts);
  const parente = placeChain(p.scene.locationId, liens).map((id) => marches?.siteDeLaPage.get(id)).find((id) => id !== undefined);
  const siteId = p.scene.voyage ? siteLePlusProche(p.scene.voyage) : (villeDeLaScene(p.scene) ?? parente ?? p.scene.alentour?.siteId ?? null);
  const site: WorldSite | undefined = marches?.world.sites.find((s) => s.id === siteId);
  const terrainDeRoute = troncon?.terrain ?? null;
  const reliefDeRoute = terrainDeRoute ? reliefDuTerrain(terrainDeRoute) : null;
  const relief = terrainDeRoute ? [...(reliefDeRoute ? [reliefDeRoute] : []), ...(site?.river ? (["river"] as const) : [])] : undefined;
  const contree = site
    ? contreeDuSite(site, { graineDePartie: reglages.world_seed, ...(relief ? { relief } : {}) })
    : contreeDuCiel(siteId ?? p.scene.locationId, p.contexte, relief ?? []);
  const terrain = terrainDeRoute ?? terrainDeLaContree(contree);

  // Les dés sont lancés dans tous les cas : un lieu vide se joue comme un autre.
  const total = p.jetDeSurvie();
  const apport = apportDeCueillette(serverRng.nextInt(6) + 1, serverRng.nextInt(6) + 1, p.modSagesse);
  if (visee === "eau") {
    const eauL = total >= TERRAIN_RULES[terrain].foragingDc ? apport.eauL : 0;
    return { heure: { visee, total, eauL, trouvailles: [], prelevements: null }, fait: phraseDeRecolte({ visee, total, trouvailles: [], eauL }) };
  }
  const gardes = p.scene.prelevements ?? [];
  const date = dateDeNature(p.scene.time.day, p.contexte.calendar, contree.climat.latitude);
  const recolte = recolter({ contree, date, terrain, visee, pression: pressionDeLaContree(gardes, contree.id, date), dejaPris: (f) => prisesDuJour(gardes, contree.id, f, date.jour), total, apport });
  const trouvailles = (recolte?.trouvailles ?? []).map((t) => ({
    ...t,
    // V4-37 donnera sa langue au peuple du lieu ; d'ici là, le vrai nom.
    nom: nomVu(t, nomsDeLEspece({ graine: reglages.world_seed || (marches?.world.seed ?? 0), espece: t.key, nomReel: t.name, langue: null, reglage: reglages.solo_nature_names }).nom),
  }));
  // Chercher sa pitance rapporte aussi de l'eau, comme avant (SRD) ; ramasser du bois ou des simples, non.
  const eauL = recolte && recolte.famille !== "wood" && recolte.famille !== "herbs" ? apport.eauL : 0;
  return {
    heure: { visee, total, eauL, trouvailles, prelevements: recolte ? noterUnPrelevement(gardes, { contree: contree.id, famille: recolte.famille, quantite: 1, date }) : null },
    fait: phraseDeRecolte({ visee, total, trouvailles, eauL }),
  };
}

// ——— Le sac ———

/** Une ligne par espèce reconnue, une par suite de signes sinon : la même récolte s'ajoute à la précédente. */
function ajouterAuSac(inv: InventoryBlockData, trouvailles: readonly (Trouvaille & { nom: string; garde: number })[], secrets: Map<string, { label: string; species: string }>): InventoryBlockData {
  const items: InventoryItem[] = [...inv.items];
  for (const t of trouvailles) {
    if (t.garde <= 0) continue;
    const k = items.findIndex((i) => i.wild && i.wild.known === t.known && i.wild.family === t.family && (t.known ? i.wild.species === t.key : "label" in i && i.label === t.nom));
    if (k >= 0) {
      items[k] = { ...items[k]!, qty: items[k]!.qty + t.garde };
      continue;
    }
    const id = crypto.randomUUID();
    if (!t.known) secrets.set(id, { label: t.name, species: t.key });
    items.push({
      id,
      label: t.nom,
      qty: t.garde,
      weight: { value: portionEnLivres(t.family), unit: "lb" },
      wild: { family: t.family, known: t.known, ...(t.known ? { species: t.key, edible: t.edible } : {}) },
    });
  }
  return { ...inv, items };
}

// ——— Les pages ———

function pageDeLEspece(t: Trouvaille): Omit<SpeciesBlockData, "finds"> {
  const w = t.kind === "plant" ? PLANTS.find((x) => x.key === t.key)?.wild : undefined;
  return { __v: 1, key: t.key, kind: t.kind, family: t.family, real_name: t.name, signs: t.signs, parts: w ? [...w.parts] : [], uses: w ? [...w.uses] : t.edible ? ["edible"] : [], periods: w ? [...w.periods] : [] };
}

async function ecrireLesPages(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; userId: string; scene: SceneState; calendrier: WeatherContext["calendar"]; trouvailles: readonly (Trouvaille & { nom: string })[] }
): Promise<void> {
  const reconnues = p.trouvailles.filter((t) => t.known);
  const [lieu, especes, [bloc]] = await Promise.all([
    getEntityById(supabase, p.scene.locationId),
    reconnues.length > 0 ? listBlocksOfTypeForWorld(supabase, p.worldId, "species") : Promise.resolve([]),
    listBlocksByTypeForEntities(supabase, [p.scene.locationId], "place_finds"),
  ]);
  if (!lieu) return;
  const jour = { day: p.scene.time.day, date: dateDuJour(p.scene.time.day, p.calendrier) };
  const ici = { place: { kind: "entity" as const, id: lieu.id }, name: lieu.name, ...jour };
  const pages = new Map<string, string>();
  for (const t of reconnues) {
    const connue = especes.map((b) => ({ b, data: zSpeciesBlockData.safeParse(b.data) })).find((x) => x.data.success && x.data.data.key === t.key);
    if (connue?.data.success) {
      pages.set(t.key, connue.b.entity_id);
      const ecrit = await updateBlockContent(supabase, {
        id: connue.b.id, expectedVersion: connue.b.version, display: connue.b.display, data: noterUnLieu(connue.data.data, ici),
        visibilityLevel: connue.b.visibility_level, visibilityScopeId: connue.b.visibility_scope_id, changedBy: p.userId,
      });
      if (!ecrit.ok) console.error("Page d'espèce non mise à jour", connue.b.entity_id, ecrit.reason);
      continue;
    }
    const page = await createEntity(supabase, { worldId: p.worldId, createdBy: p.userId, name: t.nom, entityKind: t.kind === "plant" ? "item" : "creature", aliases: [] });
    const cree = await createBlockWithData(supabase, { entityId: page.id, blockType: "species", label: "Espèce", visibilityLevel: "public", visibilityScopeId: null, createdBy: p.userId, data: noterUnLieu({ ...pageDeLEspece(t), finds: [] }, ici) });
    if (!cree.ok) console.error("Page d'espèce née sans son bloc", page.id);
    pages.set(t.key, page.id);
    await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.userId, entityId: page.id, level: "known" });
  }

  const neuves: PlaceFind[] = p.trouvailles.map((t) => ({ page: pages.has(t.key) ? { kind: "entity", id: pages.get(t.key)! } : null, name: t.nom, family: t.family, ...jour }));
  const avant = bloc ? zPlaceFindsBlockData.safeParse(bloc.data) : null;
  if (avant && !avant.success) {
    console.error("Trouvailles du lieu illisibles, laissées telles quelles", lieu.id, avant.error.issues.slice(0, 3));
    return;
  }
  const data = noterDesTrouvailles(avant?.data ?? DEFAULT_PLACE_FINDS_BLOCK_DATA, neuves);
  if (!bloc) {
    const cree = await createBlockWithData(supabase, { entityId: lieu.id, blockType: "place_finds", label: "Trouvailles", visibilityLevel: "public", visibilityScopeId: null, createdBy: p.userId, data });
    if (!cree.ok) console.error("Trouvailles du lieu non créées", lieu.id);
    return;
  }
  const ecrit = await updateBlockContent(supabase, { id: bloc.id, expectedVersion: bloc.version, display: bloc.display, data, visibilityLevel: bloc.visibility_level, visibilityScopeId: bloc.visibility_scope_id, changedBy: p.userId });
  if (!ecrit.ok) console.error("Trouvailles du lieu non écrites", lieu.id, ecrit.reason);
}

/**
 * Range la récolte : ce qui manque à la journée se mange sur place, le reste
 * va au sac, et les pages s'écrivent. « Annuler ce tour » rend le sac et la
 * pression ; ce qu'on a appris reste, comme un prix ou un visage (ADR 0186).
 */
export async function rangerLaRecolte(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; entityId: string; userId: string; scene: SceneState; calendrier: WeatherContext["calendar"]; trouvailles: readonly (Trouvaille & { nom: string })[]; mange: ReadonlyMap<string, number> }
): Promise<string[]> {
  const faits: string[] = [];
  const secrets = new Map<string, { label: string; species: string }>();
  const lignes = p.trouvailles.map((t) => ({ ...t, garde: t.portions - (p.mange.get(t.key) ?? 0) }));
  const mangees = [...p.mange.values()].reduce((s, n) => s + n, 0);
  if (mangees > 0) faits.push(mangees > 1 ? `${mangees} portions sont mangées sur place.` : "Une portion est mangée sur place.");
  if (lignes.some((l) => l.garde > 0)) {
    const ecrit = await modifierLeSac(supabase, { entityId: p.entityId, actorUserId: p.userId, changer: (inv) => ajouterAuSac(inv, lignes, secrets) });
    if (ecrit === null || "error" in ecrit) {
      console.error("Récolte non rangée dans le sac", p.entityId, ecrit);
      faits.push("La récolte n'a pas pu être rangée dans le sac.");
    } else for (const [itemId, secret] of secrets) await upsertItemSecret(supabase, { entityId: p.entityId, itemId, secret: secret as unknown as Json });
  }
  await ecrireLesPages(supabase, p);
  return faits;
}
