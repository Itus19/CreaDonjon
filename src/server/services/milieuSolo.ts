import "server-only";
import type { FaitNarrable } from "@/src/core/plume/fait";
import { dire, lePersonnage, recevoir } from "@/src/server/services/recueilDesFaits";
import { sousFormeGazeuse } from "@/src/core/rules/formeGazeuse";
import { aLaCapacite } from "@/src/core/rules/capacitesDeMonde";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { rollDice } from "@/src/core/dice/roll";
import { pieceCourante, type SceneState } from "@/src/core/rules/scene";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { flammesNuesPortees, lumiereDeLObjet } from "@/src/core/rules/lumieres";
import { remonteeDemandee, sousLEauDemande } from "@/src/core/rules/survival";
import {
  DES_DE_GLACE_FINE,
  avancerLeMilieu,
  dangersDuLieu,
  eauProfondeDuLieu,
  entreeDansLEau,
  eteintLesFlammes,
  glaceFineCede,
  glaceFineDansLeTexte,
  poidsSurLaGlace,
  protectionsDuSac,
  sortieDeLEau,
  verglasAuTour,
  type Avantage,
  type DangerDuMilieu,
  type EtatDuMilieu,
  type LieuDuMilieu,
  type ProtectionsDuMilieu,
} from "@/src/core/rules/milieu";
import { weatherForScene, type WeatherContext } from "@/src/core/weather/sceneWeather";
import { loadWeatherContext } from "@/src/server/services/sceneWeather";
import { getEntityById } from "@/src/server/repos/entities";
import { deleteFeatureEffect } from "@/src/server/repos/activeEffects";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { serverRng } from "@/src/server/services/rng";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-92 — les dangers du milieu en solo, en deux temps autour de l'horloge du
 * tour (`turnLoop.applyResolvedTurn`) :
 *
 * 1. `milieuAvantLeTour` : ce que la scène fait au personnage au moment où il
 *    agit (le verglas au début de son tour de combat, la glace fine qui cède
 *    sous ses pas, le vent et la pluie qui éteignent sa torche) ; lit la
 *    météo une fois et la rend pour le second temps.
 * 2. `milieuApresLeTemps` : une fois l'horloge avancée, les sauvegardes
 *    horaires (froid, chaleur, profondeurs) et à la minute (eau glacée),
 *    annoncées d'abord par les faits du tour ; l'Épuisement s'écrit ici.
 *
 * Les seuils viennent de la météo calculée et du lieu ; les dés du serveur
 * (règle 8). Coût (docs/QUOTAS.md) : la météo du lieu (trois lectures en
 * parallèle, comme la narration) et le nom du lieu, une fois par tour ; une
 * écriture d'Épuisement seulement quand une sauvegarde est ratée.
 */

export interface MilieuDuTour {
  contexte: WeatherContext | null;
  motsDuLieu: string;
  dangers: DangerDuMilieu[];
  effets: ResolvedEffect[];
  faits: string[];
  /** Tombé à l'eau (glace fine) ce tour. */
  aLEau: boolean;
}

const VIDE: MilieuDuTour = { contexte: null, motsDuLieu: "", dangers: [], effets: [], faits: [], aLEau: false };

const d20 = () => serverRng.nextInt(20) + 1;
/** Une sauvegarde du milieu, au dé du serveur (règle 8). */
export function jetDuMilieu(avantage: Avantage, mod: number): number {
  const a = d20();
  if (avantage === "normal") return a + mod;
  const b = d20();
  return (avantage === "advantage" ? Math.max(a, b) : Math.min(a, b)) + mod;
}

/** Le lieu et la météo d'une scène, en mots de règle. */
export function lieuDe(p: { scene: SceneState; contexte: WeatherContext; motsDuLieu: string; dansLEau: boolean }): { lieu: LieuDuMilieu; precipitation: LieuDuMilieu["precipitation"] } {
  const meteo = weatherForScene(p.contexte, p.scene.time, pieceCourante(p.scene));
  const enMer = p.scene.voyage?.troncons[p.scene.voyage.index]?.kind === "sea";
  const lieu: LieuDuMilieu = {
    temperatureC: meteo.weather.temperatureC,
    precipitation: meteo.weather.precipitation,
    wind: meteo.weather.wind,
    exposure: meteo.exposure,
    elevationM: p.contexte.elevationM ?? null,
    biome: p.contexte.biome ?? null,
    dansLEau: p.dansLEau,
    eauProfonde: enMer || eauProfondeDuLieu(p.motsDuLieu),
    motsDuLieu: p.motsDuLieu,
  };
  return { lieu, precipitation: meteo.weather.precipitation };
}

function dansLEauApres(scene: SceneState, entityId: string, texte: string, gazeux = false): boolean {
  // V4-195 (Forme gazeuse) : les liquides sont pour le nuage de brume des surfaces solides : il n'y entre pas.
  if (gazeux) return false;
  const avant = scene.milieu?.[entityId]?.dansLEau === true || scene.sousLEau?.[entityId] !== undefined;
  if (sortieDeLEau(texte)) return false;
  return avant || entreeDansLEau(texte) || (sousLEauDemande(texte) && !remonteeDemandee(texte));
}

export async function milieuAvantLeTour(
  supabase: TypedClient,
  p: { scene: SceneState | null; ctx: CharacterActionContext; campaignId: string; worldId: string; texte: string; enCombat: boolean },
): Promise<MilieuDuTour> {
  const scene = p.scene;
  if (!scene?.locationId) return VIDE;
  const [contexte, lieuEntite] = await Promise.all([
    loadWeatherContext(supabase, { worldId: p.worldId, campaignId: p.campaignId, locationId: scene.locationId, ciel: scene.ciel, ...(scene.voyage ? { voyage: scene.voyage } : {}) }),
    getEntityById(supabase, scene.locationId),
  ]);
  const motsDuLieu = [lieuEntite?.name ?? "", pieceCourante(scene) ?? ""].join(" ");
  const gazeux = sousFormeGazeuse(p.ctx.activeEffects.flatMap((e) => e.conditions));
  const { lieu, precipitation } = lieuDe({ scene, contexte, motsDuLieu, dansLEau: dansLEauApres(scene, p.ctx.entityId, p.texte, gazeux) });
  const dangers = dangersDuLieu({ ...lieu, natifDeLAltitude: aLaCapacite(p.ctx.sheet.worldCapabilities, "altitude.native") });
  const effets: ResolvedEffect[] = [];
  const faits: string[] = [];
  let aLEau = false;

  // Le verglas, au début de chacun de ses tours de combat : Dextérité DD 10 ou à terre.
  if (p.enCombat && dangers.includes("verglas")) {
    const types: FaitNarrable[] = [];
    const v = verglasAuTour({ nom: p.ctx.entityName, total: d20() + p.ctx.sheet.savingThrows.dex.mod, acteur: lePersonnage(p.ctx), types });
    recevoir(types);
    faits.push(v.fait);
    if (v.aTerre) effets.push({ action: "apply_condition", who: p.ctx.entityId, key: "prone" });
  }
  // La glace fine : la phrase y engage le personnage ; 3d10 × 5 kg contre son poids et sa charge.
  // V4-195 (Forme gazeuse) : la glace fine ne cède pas sous un nuage de brume.
  if (dangers.includes("glace_fine") && glaceFineDansLeTexte(p.texte) && !gazeux) {
    const des = Array.from({ length: DES_DE_GLACE_FINE.nombre }, () => rollDice(1, DES_DE_GLACE_FINE.faces, serverRng).total);
    const poids = poidsSurLaGlace({ taille: p.ctx.sheet.size.value, chargeKg: p.ctx.sheet.encumbrance.carried * 0.4536 });
    const glace = glaceFineCede({ poidsKg: poids, des });
    if (glace.cede) {
      aLEau = true;
      faits.push(dire({ sorte: "glace_cede", acteur: lePersonnage(p.ctx), mesures: { kg: Math.round(poids), kg_max: glace.tolerance } }));
    } else faits.push(dire({ sorte: "glace_tient", acteur: lePersonnage(p.ctx) }));
  }
  // Le vent fort et la forte pluie éteignent les flammes nues qu'il porte (torche, bougie, lampe ; pas une lanterne).
  if (lieu.exposure !== "indoor" && eteintLesFlammes(dangers, precipitation)) {
    for (const flamme of flammesNuesPortees(p.ctx.activeEffects)) {
      await deleteFeatureEffect(supabase, flamme.instanceId);
      faits.push(dire({ sorte: "flamme_eteinte", acteur: lePersonnage(p.ctx), moyen: { cle: flamme.ruleKey ?? "", nom: lumiereDeLObjet(flamme.ruleKey)?.defini ?? flamme.label.toLowerCase() }, ...(dangers.includes("vent_fort") ? {} : { circonstances: ["pluie" as const] }) }));
    }
  }
  return { contexte, motsDuLieu, dangers, effets, faits, aLEau };
}

/** Ce qui protège le personnage du milieu : ses résistances, son sac, son armure, sa nage. Rien n'est relu. */
export function protectionsDuPersonnage(ctx: CharacterActionContext, dort: boolean): ProtectionsDuMilieu {
  const sac = (ctx.inventoryData?.items ?? [])
    .filter((i) => i.qty > 0)
    .map((i) => ("label" in i ? { cle: null, nom: i.label } : { cle: i.ref.kind === "rule" ? i.ref.key : null, nom: i.ref.kind === "rule" ? (ctx.ruleNameByKey[i.ref.key] ?? i.ref.key) : "" }));
  const defenses = ctx.sheet.damageDefenses;
  return {
    resistances: [...defenses.resist, ...defenses.immune],
    dort,
    ...protectionsDuSac(sac),
    armure: ctx.sheet.armorWorn,
    vitesseDeNage: (ctx.sheet.speeds.swim?.value ?? 0) > 0,
    conScore: ctx.sheet.abilities.con.score,
  };
}

/**
 * Une fois l'horloge avancée : les sauvegardes que le temps passé exposé
 * demande. Rend la scène avec l'état du milieu du personnage, et les faits ;
 * l'Épuisement gagné est déjà écrit.
 */
export async function milieuApresLeTemps(
  supabase: TypedClient,
  p: { scene: SceneState; avant: MilieuDuTour; ctx: CharacterActionContext; campaignId: string; callerId: string; texte: string; minutes: number; dort: boolean },
): Promise<{ scene: SceneState; faits: string[] }> {
  if (!p.avant.contexte) return { scene: p.scene, faits: [] };
  const entityId = p.ctx.entityId;
  const dansLEau = p.avant.aLEau || dansLEauApres(p.scene, entityId, p.texte, sousFormeGazeuse(p.ctx.activeEffects.flatMap((e) => e.conditions)));
  const { lieu } = lieuDe({ scene: p.scene, contexte: p.avant.contexte, motsDuLieu: p.avant.motsDuLieu, dansLEau });
  const dangers = dangersDuLieu({ ...lieu, natifDeLAltitude: aLaCapacite(p.ctx.sheet.worldCapabilities, "altitude.native") });
  const etatAvant = p.scene.milieu?.[entityId] ?? null;
  const runtime = dangers.length > 0 && etatAvant ? await getEntityRuntimeState(supabase, entityId, p.campaignId) : null;
  const types: FaitNarrable[] = [];
  const r = avancerLeMilieu({
    acteur: lePersonnage(p.ctx),
    types,
    etat: etatAvant,
    dangers,
    minutes: p.minutes,
    nom: p.ctx.entityName,
    protections: protectionsDuPersonnage(p.ctx, p.dort),
    jet: (carac, avantage) => jetDuMilieu(avantage, p.ctx.sheet.savingThrows[carac].mod),
    epuisementAvant: runtime?.exhaustion ?? 0,
    jour: p.scene.time.day,
  });
  recevoir(types);
  if (r.epuisement > 0 && runtime) {
    await applyRuntimeStateChange(supabase, {
      entityId,
      campaignId: p.campaignId,
      patch: { exhaustion: Math.min(6, runtime.exhaustion + r.epuisement) },
      note: "Dangers du milieu",
      actor: "system",
      actorUserId: p.callerId,
    });
  }
  const etat: EtatDuMilieu | null = r.etat ? { ...r.etat, ...(dansLEau ? { dansLEau: true as const } : {}) } : dansLEau ? { actifs: [], minutes: {}, heuresDeChaleur: 0, minutesEnEauGlacee: 0, dansLEau: true } : null;
  const milieu = { ...(p.scene.milieu ?? {}) };
  if (etat) milieu[entityId] = etat;
  else delete milieu[entityId];
  const scene: SceneState = { ...p.scene, milieu };
  if (Object.keys(milieu).length === 0) delete scene.milieu;
  return { scene, faits: r.faits };
}

/** Le vent fort plaque au sol qui vole : le tour suivant, il tombe de sa hauteur (lu par la chute du vol, V4-182). */
export function ventFortAuVol(m: MilieuDuTour): boolean {
  return m.dangers.includes("vent_fort");
}
