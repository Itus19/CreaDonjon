import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { PresentsTires } from "@/src/core/rules/presentsDuTour";
import type { GameTime, SceneState } from "@/src/core/rules/scene";
import { nouvellesNonDites } from "@/src/core/rules/sceneLife";
import { pieceCourante } from "@/src/core/rules/scenePresence";
import type { GesteARaconter } from "@/src/core/plume/gesteDuPersonnage";
import { cleDuTemps, direLaScene, type SceneAuJournal } from "@/src/core/rules/texteDeScene";
import { weatherForScene } from "@/src/core/weather/sceneWeather";
import { lumiereAvecFlamme } from "@/src/core/plume/sensible";
import type { SpacePlan } from "@/src/core/worldgen/spacePlan";
import { ceQuiSeSent } from "@/src/server/services/ceQuiSeSent";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { loadWeatherContext } from "@/src/server/services/sceneWeather";
import { direLEvenement } from "@/src/core/worldgen/events";
import { getCampaignTableSettingsRaw } from "@/src/server/repos/campaigns";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { nommerLesNouvelles } from "@/src/server/services/turnContext";

type TypedClient = SupabaseClient<Database>;

const enMinutes = (t: GameTime) => (t.day * 24 + t.hour) * 60 + t.minute;

/**
 * V4-226 — La scène dite par le moteur, à partir de ce qu'il vient de décider
 * pour ce tour. Le texte est pur (`texteDeScene.ts`) ; ici, les lectures.
 *
 * Coût (docs/QUOTAS.md) : rien pour un tour sans geste ni nouveauté. En entrant quelque part,
 * le nom du lieu ; en entrant ou quand l'heure a changé, la météo (quatre
 * lectures) et ce qui se sent (une à trois, `ceQuiSeSent.ts`) ; le nom des
 * personnes parties, seulement s'il y en a. Quand le personnage a fait un geste
 * (V4-319), le réglage de la partie ; son nom, à la troisième personne seulement.
 */
export async function direLaSceneDuTour(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; playerEntityId: string; eventId: string; entre: boolean },
  t: {
    graine: number;
    scene: SceneState;
    gestesDesPresents: PresentsTires["faits"];
    presents: readonly { id: string; name: string }[];
    presences: number | null;
    reperes: readonly string[];
    /** Le plan de la pièce, quand on vient de le lire en y entrant. */
    plan: SpacePlan | null;
    phrases: readonly string[];
    /** V4-319 : ce que le moteur a lu du geste, où que mène le personnage (`ici` : la pièce ou le lieu d'arrivée). */
    gestes: (ici: string | null) => readonly GesteARaconter[];
    /** La scène dite au tour d'avant. */
    avant: SceneAuJournal | null;
  }
): Promise<SceneAuJournal> {
  const { scene, avant } = t;
  // Sur la route, on n'entre nulle part : le voyage a ses propres faits.
  const entre = p.entre && !scene.voyage;
  const ecoulees = avant ? enMinutes(scene.time) - enMinutes(avant.moment) : null;
  const relireLeTemps = entre || avant === null || avant.meteo === null || avant.moment.day !== scene.time.day || avant.moment.hour !== scene.time.hour;

  const news = nouvellesNonDites(scene);
  const cle = (n: { id: string; change: string }) => `${n.id}:${n.change}`;
  const deja = new Set(avant?.nouvelles ?? []);
  const [lieu, contexte, mouvements] = await Promise.all([
    entre ? listEntitiesByIds(supabase, [scene.locationId]).then((r) => r[0]?.name ?? null) : null,
    relireLeTemps ? loadWeatherContext(supabase, { worldId: p.worldId, campaignId: p.campaignId, locationId: scene.locationId, ...(scene.voyage ? { voyage: scene.voyage } : {}) }) : null,
    nommerLesNouvelles(supabase, { news: news.filter((n) => !deja.has(cle(n))), playerEntityId: p.playerEntityId, connus: t.presents }),
  ]);
  // V4-50 : la violence se dit crûment ou sobrement, selon le réglage de la partie.
  const gestes = t.gestes(p.entre && !scene.voyage ? (pieceCourante(scene) ?? lieu) : null);
  const recit = gestes.length > 0 || mouvements.some((m) => m.change === "event") ? parseTableSettings(await getCampaignTableSettingsRaw(supabase, p.campaignId)).recit : null;
  const crue = recit?.violence_crue === true;
  const nom = recit?.personne === "il" && gestes.length > 0 ? ((await listEntitiesByIds(supabase, [p.playerEntityId]))[0]?.name ?? null) : null;
  const meteo = contexte ? weatherForScene(contexte, scene.time, pieceCourante(scene)) : null;
  const sensible = contexte && meteo ? await ceQuiSeSent(supabase, p, { scene, contexte, meteo, presences: t.presences, plan: t.plan }) : null;
  const cleMeteo = meteo ? cleDuTemps(meteo) : (avant?.meteo ?? null);

  const dite = direLaScene({
    graine: t.graine,
    tour: p.eventId,
    moment: scene.time,
    lumiere: lumiereAvecFlamme(scene.lighting, sensible?.flamme === true),
    lieu: lieu ?? "",
    piece: pieceCourante(scene),
    entre: entre && lieu !== null,
    ecoulees,
    meteo: meteo && (entre || cleMeteo !== avant?.meteo) ? meteo : null,
    reperes: t.reperes,
    presences: t.presences,
    mouvements: mouvements.map((m) => (m.change === "event" ? { ...m, nom: direLEvenement(m.nom, crue) } : m)),
    gestes: t.gestesDesPresents,
    phrases: t.phrases,
    sensible,
    // Sans son nom, un récit à la troisième personne n'aurait pas de sujet.
    ...(recit && (recit.personne !== "il" || nom !== null) ? { geste: { gestes, personne: recit.personne, nom: nom ?? "" } } : {}),
    dejaDites: avant?.tournures ?? [],
  });
  return { texte: dite?.texte ?? null, tournures: dite?.tournures ?? [], moment: scene.time, meteo: cleMeteo, nouvelles: news.map(cle) };
}
