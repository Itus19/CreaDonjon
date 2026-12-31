import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { advanceSceneTime, type SceneState } from "@/src/core/rules/scene";
import {
  DANGERS_DU_MILIEU,
  NOMS_DES_DANGERS,
  avancerLeMilieu,
  basculerLeDanger,
  dangersDuLieu,
  dangersEnJeu,
  eteintLesFlammes,
  ventFortSurLaScene,
  ventFortSurLeVol,
  verglasAuTour,
  zDangerDuMilieu,
  type DangerDuMilieu,
} from "@/src/core/rules/milieu";
import { hauteurEnVol } from "@/src/core/rules/enVol";
import { flammesNuesPortees, lumiereDeLObjet } from "@/src/core/rules/lumieres";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";
import { isCampaignGm } from "@/src/server/repos/campaigns";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { getEntityById } from "@/src/server/repos/entities";
import { deleteFeatureEffect } from "@/src/server/repos/activeEffects";
import { loadWeatherContext } from "@/src/server/services/sceneWeather";
import { getCampaign } from "@/src/server/services/campaigns";
import { porteursDeLaCampagne } from "@/src/server/services/afflictionsEnBase";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { journalCombatEvent, patchCombatParticipant } from "@/src/server/services/combats";
import { targetSaveBonus } from "@/src/server/services/participantSave";
import { serverRng } from "@/src/server/services/rng";
import { jetDuMilieu, lieuDe, protectionsDuPersonnage } from "@/src/server/services/milieuSolo";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-92 — l'outil « Milieu » du MJ à la table (esquisse A) : les dangers que
 * la météo du lieu donne, ceux que le MJ pose ou retire d'un geste, et
 * « Une heure passe » qui lance les sauvegardes des personnes choisies. Le
 * combat lit ce qui est en jeu (`milieuPose.enJeu`, figé ici) sans relire la
 * météo : le verglas fait tomber au début du tour.
 *
 * Coût (docs/QUOTAS.md) : à l'ouverture, la scène, la météo du lieu (trois
 * lectures en parallèle), le nom du lieu et la fiche de chaque personnage
 * (pour ses protections) ; une écriture de la scène si ce qui est en jeu a
 * changé. Jamais en sondage : relu après un geste seulement.
 */

export const zGesteDuMilieu = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("basculer"), danger: zDangerDuMilieu, actif: z.boolean() }).strict(),
  z.object({ kind: z.literal("heure"), cibles: z.array(z.string().uuid()).max(40) }).strict(),
]);
export type GesteDuMilieu = z.infer<typeof zGesteDuMilieu>;

export interface DangerLu {
  danger: DangerDuMilieu;
  nom: string;
  /** Lu dans la météo et le lieu. */
  lu: boolean;
  /** En jeu (lu ou posé, moins retiré). */
  enJeu: boolean;
}
export interface PersonneDuMilieu {
  cle: string;
  nom: string;
  /** Ce qui la protège, en mots (« couverture : avantage »), vide sans protection. */
  protections: string[];
}
export interface VueDuMilieu {
  lieu: string | null;
  /** La météo en mots, `null` sans lieu de scène. */
  meteo: { temperatureC: number; precipitation: string; wind: string; elevationM: number | null } | null;
  dangers: DangerLu[];
  personnes: PersonneDuMilieu[];
  /** La scène a une horloge : « Une heure passe » peut l'avancer. */
  horloge: boolean;
}

async function lireLaMeteo(supabase: TypedClient, campaignId: string, worldId: string, scene: SceneState | null) {
  if (!scene?.locationId) return null;
  const [contexte, lieu] = await Promise.all([
    loadWeatherContext(supabase, { worldId, campaignId, locationId: scene.locationId, ciel: scene.ciel, ...(scene.voyage ? { voyage: scene.voyage } : {}) }),
    getEntityById(supabase, scene.locationId),
  ]);
  const { lieu: l } = lieuDe({ scene, contexte, motsDuLieu: lieu?.name ?? "", dansLEau: false });
  return { nom: lieu?.name ?? null, lieu: l, lus: dangersDuLieu(l) };
}

const motsDesProtections = (p: ReturnType<typeof protectionsDuPersonnage>): string[] => {
  const out: string[] = [];
  if (p.resistances.includes("cold")) out.push("résiste au froid");
  if (p.resistances.includes("fire")) out.push("résiste au feu");
  if (p.vetementsDHiver) out.push("vêtements d'hiver");
  if (p.couverture) out.push("couverture : avantage");
  if (p.sacDeCouchage) out.push("sac de couchage");
  if (p.eauPotable) out.push("eau potable");
  if (p.armure === "medium" || p.armure === "heavy") out.push("armure : désavantage à la chaleur");
  return out;
};

export async function vueDuMilieu(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<VueDuMilieu | "forbidden" | "not_found"> {
  if (!(await isCampaignGm(supabase, { campaignId: p.campaignId, userId: p.userId }))) return "forbidden";
  const campagne = await getCampaign(supabase, p.campaignId);
  if (!campagne) return "not_found";
  const [scene, { porteurs }] = await Promise.all([getSceneState(supabase, p.campaignId), porteursDeLaCampagne(supabase, p.campaignId)]);
  const meteo = await lireLaMeteo(supabase, p.campaignId, campagne.worldId, scene);
  const lus = meteo?.lus ?? [];
  const enJeu = dangersEnJeu(lus, scene?.milieuPose);
  // Figer ce qui est en jeu pour la bascule du combat, s'il a changé (la météo avance avec l'horloge).
  if (scene && (scene.milieuPose?.enJeu ?? []).join() !== enJeu.join()) {
    await putSceneState(supabase, { campaignId: p.campaignId, state: { ...scene, milieuPose: { ajoutes: scene.milieuPose?.ajoutes ?? [], retires: scene.milieuPose?.retires ?? [], enJeu } }, updatedBy: p.userId });
  }
  const pjs = porteurs.filter((x) => x.estPj && x.entityId);
  const fiches = await Promise.all(pjs.map((x) => resolveCharacterActionContext(supabase, x.entityId!, p.campaignId, "fr")));
  return {
    lieu: meteo?.nom ?? null,
    meteo: meteo ? { temperatureC: meteo.lieu.temperatureC, precipitation: meteo.lieu.precipitation, wind: meteo.lieu.wind, elevationM: meteo.lieu.elevationM } : null,
    dangers: DANGERS_DU_MILIEU.map((d) => ({ danger: d, nom: NOMS_DES_DANGERS[d], lu: lus.includes(d), enJeu: enJeu.includes(d) })),
    personnes: pjs.map((x, i) => ({ cle: x.entityId!, nom: x.nom, protections: fiches[i] ? motsDesProtections(protectionsDuPersonnage(fiches[i]!, false)) : [] })),
    horloge: scene !== null,
  };
}

/** Le geste du MJ : allumer ou éteindre un danger, ou faire passer une heure pour les personnes choisies. */
export async function jouerLeMilieu(supabase: TypedClient, p: { campaignId: string; userId: string; geste: GesteDuMilieu }): Promise<{ faits: string[] } | "forbidden" | "not_found" | { erreur: string }> {
  if (!(await isCampaignGm(supabase, { campaignId: p.campaignId, userId: p.userId }))) return "forbidden";
  const campagne = await getCampaign(supabase, p.campaignId);
  if (!campagne) return "not_found";
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene) return { erreur: "La campagne n'a pas encore de scène." };
  const meteo = await lireLaMeteo(supabase, p.campaignId, campagne.worldId, scene);
  const lus = meteo?.lus ?? [];
  const g = p.geste;

  if (g.kind === "basculer") {
    const pose = basculerLeDanger(scene.milieuPose, g.danger, g.actif, lus);
    const enJeu = dangersEnJeu(lus, pose);
    await putSceneState(supabase, { campaignId: p.campaignId, state: { ...scene, milieuPose: { ...pose, enJeu } }, updatedBy: p.userId });
    const faits = [`${NOMS_DES_DANGERS[g.danger][0]!.toUpperCase()}${NOMS_DES_DANGERS[g.danger].slice(1)} : ${g.actif ? "en jeu" : "retiré"}.`];
    // Le vent fort et la forte pluie éteignent les flammes nues que portent les personnages (torche, bougie, lampe).
    if (g.actif && eteintLesFlammes([g.danger], meteo?.lieu.precipitation ?? "downpour")) faits.push(...(await eteindreLesFlammesDesPj(supabase, p.campaignId, g.danger)));
    return { faits };
  }

  // Une heure passe : l'horloge avance, puis chaque personne choisie fait les sauvegardes que le milieu demande.
  if (g.cibles.length === 0) return { erreur: "Choisissez au moins une personne." };
  const enJeu = dangersEnJeu(lus, scene.milieuPose);
  let suite: SceneState = advanceSceneTime(scene, 60);
  const faits: string[] = ["Une heure passe."];
  const milieu = { ...(suite.milieu ?? {}) };
  for (const cle of g.cibles) {
    const ctx = await resolveCharacterActionContext(supabase, cle, p.campaignId, "fr");
    if (!ctx) continue;
    const runtime = await getEntityRuntimeState(supabase, cle, p.campaignId);
    const avant = milieu[cle];
    // À la table, le MJ a annoncé le danger en le posant : l'heure compte d'emblée.
    const r = avancerLeMilieu({
      etat: { actifs: enJeu, minutes: avant?.minutes ?? {}, heuresDeChaleur: avant?.heuresDeChaleur ?? 0, minutesEnEauGlacee: avant?.minutesEnEauGlacee ?? 0, ...(avant?.altitudeDepuis !== undefined ? { altitudeDepuis: avant.altitudeDepuis } : {}) },
      dangers: enJeu,
      minutes: 60,
      nom: ctx.entityName,
      protections: protectionsDuPersonnage(ctx, false),
      jet: (carac, avantage) => jetDuMilieu(avantage, ctx.sheet.savingThrows[carac].mod),
      epuisementAvant: runtime.exhaustion,
      jour: suite.time.day,
    });
    faits.push(...r.faits);
    if (r.etat) milieu[cle] = r.etat;
    else delete milieu[cle];
    if (r.epuisement > 0) {
      await applyRuntimeStateChange(supabase, { entityId: cle, campaignId: p.campaignId, patch: { exhaustion: Math.min(6, runtime.exhaustion + r.epuisement) }, note: "Dangers du milieu", actor: "gm", actorUserId: p.userId });
    }
  }
  suite = { ...suite, milieu };
  if (Object.keys(milieu).length === 0) delete suite.milieu;
  await putSceneState(supabase, { campaignId: p.campaignId, state: suite, updatedBy: p.userId });
  if (faits.length === 1) faits.push("Le milieu ne demande aucune sauvegarde.");
  return { faits };
}

async function eteindreLesFlammesDesPj(supabase: TypedClient, campaignId: string, danger: DangerDuMilieu): Promise<string[]> {
  const { porteurs } = await porteursDeLaCampagne(supabase, campaignId);
  const faits: string[] = [];
  for (const x of porteurs.filter((y) => y.estPj && y.entityId)) {
    const ctx = await resolveCharacterActionContext(supabase, x.entityId!, campaignId, "fr");
    for (const flamme of ctx ? flammesNuesPortees(ctx.activeEffects) : []) {
      await deleteFeatureEffect(supabase, flamme.instanceId);
      faits.push(`${danger === "vent_fort" ? "Le vent" : "La pluie"} éteint ${lumiereDeLObjet(flamme.ruleKey)?.defini ?? flamme.label.toLowerCase()} de ${x.nom}.`);
    }
  }
  return faits;
}

/**
 * À la bascule du combat : l'entrant qui commence son tour sur le verglas
 * fait sa sauvegarde de Dextérité DD 10, au dé du serveur, sinon il tombe À
 * terre. Une lecture (la scène) ; rien sans verglas en jeu.
 */
export async function verglasALaBascule(
  supabase: TypedClient,
  p: { combat: CombatRow; entrant: CombatParticipantRow; isPc: boolean; worldId: string; actorUserId: string },
): Promise<void> {
  const scene = await getSceneState(supabase, p.combat.campaign_id);
  if (!scene?.milieuPose?.enJeu.includes("verglas")) return;
  const etats = Array.isArray(p.entrant.conditions) ? p.entrant.conditions.filter((c): c is string => typeof c === "string") : [];
  if (etats.includes("prone")) return;
  const { bonus } = await targetSaveBonus(supabase, { target: p.entrant, isPc: p.isPc, ability: "dex", campaignId: p.combat.campaign_id, worldId: p.worldId, locale: "fr" });
  const v = verglasAuTour({ nom: p.entrant.label, total: serverRng.nextInt(20) + 1 + bonus });
  if (v.aTerre) await patchCombatParticipant(supabase, { participantId: p.entrant.id, patch: { conditions: [...etats, "prone"] }, actorUserId: p.actorUserId, note: "Verglas" });
  await journalCombatEvent(supabase, p.combat, { target: "combat", targetId: p.combat.id, before: null, after: null, note: v.fait, actorUserId: p.actorUserId, actor: "gm" });
}


/**
 * V4-92 — À la fin de son tour, une créature encore en l'air par vent fort
 * (mis en jeu par le MJ) ne tient pas : elle tombe. On la met À terre, ce qui
 * ouvre la fenêtre de chute de V4-182 (le MJ, ou la joueuse, lance les dés).
 */
export async function ventALaBascule(
  supabase: TypedClient,
  p: { combat: CombatRow; sortant: CombatParticipantRow; actorUserId: string },
): Promise<void> {
  const metres = hauteurEnVol(p.sortant.conditions);
  if (metres === null) return;
  const etats = Array.isArray(p.sortant.conditions) ? p.sortant.conditions.filter((c): c is string => typeof c === "string") : [];
  if (etats.includes("prone")) return;
  if (!ventFortSurLaScene(await getSceneState(supabase, p.combat.campaign_id), null)) return;
  const v = ventFortSurLeVol({ nom: p.sortant.label, metres });
  if (!v.tombe) return;
  await patchCombatParticipant(supabase, { participantId: p.sortant.id, patch: { conditions: [...etats, "prone"] }, actorUserId: p.actorUserId, note: "Vent fort" });
  if (v.fait) await journalCombatEvent(supabase, p.combat, { target: "combat", targetId: p.combat.id, before: null, after: null, note: v.fait, actorUserId: p.actorUserId, actor: "gm" });
}
