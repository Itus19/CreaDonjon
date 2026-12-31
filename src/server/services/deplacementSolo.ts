import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import { pieceCourante } from "@/src/core/rules/scenePresence";
import { terrainDifficileDuLieu, terrainPourLePas, FACTEUR_TERRAIN_DIFFICILE, type Allure, type AutreSurLePlan } from "@/src/core/rules/deplacement";
import type { Point } from "@/src/core/rules/geometry";
import type { TerrainDuPlan } from "@/src/core/rules/planPaths";
import { tailleDe, TAILLE_PJ_PAR_DEFAUT, type Taille } from "@/src/core/rules/tailles";
import { dansLaZone, facteurDesZonesEn, MARQUE_FORME_GAZEUSE, ventsContraires, zonesDuPas } from "@/src/core/rules/zones";
import type { RoomExposure } from "@/src/core/schemas/blocks/rooms";
import { weatherForScene } from "@/src/core/weather/sceneWeather";
import { DIFFICULT_GROUND_WORDS_FR } from "@/src/i18n/fr";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { getEntityById } from "@/src/server/repos/entities";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import { porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";
import { loadWeatherContext } from "@/src/server/services/sceneWeather";
import { etatsDeLaLigne } from "@/src/server/services/turnBudgetWrite";
import { campDeLaLigne, lireLesZones, type ScèneDesZones } from "@/src/server/services/zonesLecture";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-91 — le sol du lieu est-il un terrain difficile ? Le nom du lieu et de la
 * pièce (marais, éboulis, broussailles…), ou la neige qui tombe quand on est
 * dehors. Faute de mieux, c'est tout le plan qui l'est (le sol d'un plan n'a
 * pas encore de cases à lui).
 *
 * Coût : l'entité du lieu (une lecture) ; dehors seulement, le contexte de la
 * météo (`loadWeatherContext`, comme le DD fin d'une escalade).
 */
export async function solDifficileDuLieu(
  supabase: TypedClient,
  p: { scene: SceneState; exposure: RoomExposure | null; worldId: string; campaignId: string },
): Promise<boolean> {
  const lieu = await getEntityById(supabase, p.scene.locationId);
  const piece = pieceCourante(p.scene);
  let neigeDehors = false;
  if (p.exposure === "outdoor") {
    const ctx = await loadWeatherContext(supabase, { worldId: p.worldId, campaignId: p.campaignId, locationId: p.scene.locationId, ciel: p.scene.ciel, ...(p.scene.voyage ? { voyage: p.scene.voyage } : {}) });
    const meteo = weatherForScene(ctx, p.scene.time, piece);
    neigeDehors = meteo.exposure === "outdoor" && meteo.weather.precipitation === "snow";
  }
  return terrainDifficileDuLieu({ noms: [lieu?.name ?? "", piece ?? ""], mots: DIFFICULT_GROUND_WORDS_FR, neigeDehors });
}

/** V4-182 — les zones du combat lues une fois, de quoi dire le facteur de terrain de chaque ligne. */
export interface ZonesDuTerrain {
  scene: ScèneDesZones;
  pcIds: ReadonlySet<string>;
}

/**
 * Les zones du combat pour le coût du pas. Une panne rend `null` : le pas se
 * compte alors sans elles (le journal du serveur le dit).
 *
 * Coût : les personnages de la partie, les effets du combat.
 */
export async function lireZonesDuTerrain(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; rows: readonly CombatParticipantRow[] },
): Promise<ZonesDuTerrain | null> {
  try {
    const pcIds = new Set((await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
    const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: p.combatId, lignes: p.rows, pcEntityIds: pcIds, callerIsGm: true });
    return { scene, pcIds };
  } catch (e) {
    console.error("Zones du combat illisibles pour le coût du pas", p.combatId, e);
    return null;
  }
}

/**
 * Le facteur de terrain des zones qui touchent cette ligne (terrain difficile,
 * D6 : le clerc ne se ralentit pas dans ses Esprits gardiens) ; `undefined`
 * quand aucune n'en pose.
 */
export function facteurDesZonesPour(
  z: ZonesDuTerrain | null,
  ligne: CombatParticipantRow,
  trajet?: { de: Point; vers: Point },
): ((pt: Point) => number) | undefined {
  if (!z) return undefined;
  const creature = { id: porteurDeLaLigne(ligne, z.pcIds), team: campDeLaLigne(ligne, z.pcIds) };
  // V4-186 : aussi le mur qu'on traverse lentement (Mur d'épines : quatre mètres par mètre), pour tout le monde.
  const touchent = zonesDuPas(z.scene.zones, creature, z.scene.campDe).filter((zone) => zone.zone.scene?.difficult_terrain || (zone.zone.wall?.movement_cost ?? 0) > 1);
  // V4-187 : marcher contre une Bourrasque coûte double, comme un terrain difficile.
  const contraires = trajet ? ventsContraires(z.scene.zones, trajet.de, trajet.vers) : [];
  if (touchent.length === 0 && contraires.length === 0) return undefined;
  return (pt) => Math.max(facteurDesZonesEn(touchent, pt), contraires.some((zone) => dansLaZone(zone, pt)) ? FACTEUR_TERRAIN_DIFFICILE : 1);
}

/**
 * V4-91 — le terrain d'un pas du personnage sur le plan du combat : les zones
 * qui le touchent (terrain difficile, D6), le sol du lieu, l'espace des autres
 * (barré ou difficile selon la taille et le camp), et les gênes de son allure.
 *
 * Coût : les fiches (taille) des autres lignes, les personnages de la partie,
 * les effets du combat (les zones). Une fois par pas.
 */
export async function terrainDuPjEnCombat(
  supabase: TypedClient,
  p: {
    campaignId: string;
    combatId: string;
    rows: readonly CombatParticipantRow[];
    pj: CombatParticipantRow;
    at: Readonly<Record<string, Point>>;
    taille: Taille;
    allure: Allure;
    lieuDifficile: boolean;
    /** V4-187 : où il va ; dans une ligne de vent, aller vers son porteur coûte le double (Bourrasque). */
    vers?: Point;
  },
): Promise<TerrainDuPlan> {
  const definitions = await definitionsDEtatsDeLaCampagne(supabase, p.campaignId);
  const autresLignes = p.rows.filter((r) => r.id !== p.pj.id && p.at[r.id]);
  const fiches = autresLignes.length > 0 ? await listBlocksByTypesForEntities(supabase, autresLignes.flatMap((r) => (r.entity_id ? [r.entity_id] : [])), ["statblock"]) : [];
  const tailleDeLaLigne = (r: CombatParticipantRow): Taille => {
    const bloc = fiches.find((b) => b.entity_id === r.entity_id);
    const size = bloc && typeof bloc.data === "object" && bloc.data !== null && !Array.isArray(bloc.data) ? bloc.data.size : undefined;
    return tailleDe(typeof size === "string" ? size : null) ?? TAILLE_PJ_PAR_DEFAUT;
  };
  const autres: AutreSurLePlan[] = autresLignes.map((r) => ({
    point: p.at[r.id]!,
    taille: tailleDeLaLigne(r),
    allie: r.is_ally === p.pj.is_ally,
    neutralise: (r.hp_current ?? 1) <= 0 || etatsDeLaLigne(r, undefined, definitions).etats.includes("incapacitated"),
  }));
  const ici = p.at[p.pj.id];
  const facteurDesZones = facteurDesZonesPour(await lireZonesDuTerrain(supabase, p), p.pj, ici && p.vers ? { de: ici, vers: p.vers } : undefined);
  // V4-181 : sous Forme gazeuse, il entre dans l'espace des autres et l'occupe.
  const penetre = Array.isArray(p.pj.conditions) && p.pj.conditions.some((c) => typeof c === "string" && c === MARQUE_FORME_GAZEUSE);
  return terrainPourLePas({ allure: p.allure, soi: p.taille, autres, lieuDifficile: p.lieuDifficile, penetre, ...(facteurDesZones ? { facteurDesZones } : {}) });
}
