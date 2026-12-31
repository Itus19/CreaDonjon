import "server-only";
import { pageDesLangues } from "@/src/core/rules/langues";
import { comprendLesSignes, connaitLaSecrete, enSignes } from "@/src/core/rules/languesSecretes";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { SIGNES_FR } from "@/src/i18n/languesFr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { eventTypeOf } from "@/src/core/worldgen/events";
import { dire } from "@/src/server/services/recueilDesFaits";
import { defaitesRecentes, DEFAITES_GARDEES, risqueDeDire, sujetTuIci, type ParoleDIci } from "@/src/core/worldgen/paroleEnVille";
import type { SujetInterdit } from "@/src/core/worldgen/voix";
import { enAvanceIci, paroleDeLaScene } from "@/src/core/rules/sceneLife";
import { villeDuResume, type HistorySummary } from "@/src/core/schemas/blocks/historySummary";
import { axesDepuisJson } from "@/src/core/psyche/perception";
import { SUJET_TU_FR } from "@/src/i18n/voixFr";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { prisDansLOmbre } from "@/src/server/services/justice";
import { serverRng } from "@/src/server/services/rng";
import { delaisPerimes, heuresDesNouvelles, marquerLAnnonce, nommeLaVille, nouvelleAnnoncee, nouvelleUtile, phraseDeLAnnonce, type DelaisDeNouvelles } from "@/src/core/worldgen/nouvelles";
import { seasonOfDate } from "@/src/core/calendar/startDate";
import { anneeDesNouvelles, sceneCalendarDate, type SceneState } from "@/src/core/rules/scene";
import { capitaleDuMaitre } from "@/src/core/worldgen/history/present";
import { esquissesIci, presentsIci } from "@/src/core/rules/scenePresence";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { magieCouranteDeLaVille } from "@/src/core/worldgen/savoirs";
import { listBlocksByTypeForEntities, listBlocksOfTypeForWorld } from "@/src/server/repos/blocks";
import { weekOfDay } from "@/src/server/services/effetsDIntrigue";
import { ecrireHautsFaits } from "@/src/server/services/hautsFaits";
import { lireLaCarte } from "@/src/server/services/lieuxAlentour";
import { addAttitudeEvent } from "@/src/server/services/psyche";
import { getCalendar } from "@/src/server/services/worlds";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-46 (specs/vie-du-monde.md §8.1) — Les délais des nouvelles vers la ville
 * où l'on est, par les routes de la carte, gardés dans la scène : les rumeurs
 * des autres villes, la réputation et le récit les lisent sans rien relire.
 *
 * V4-325 : avec eux, le délai depuis la capitale de l'État et l'année du
 * calendrier, lus dans les mêmes lectures.
 *
 * Coût (docs/QUOTAS.md) : rien tant qu'ils valent (même ville, moins d'un
 * mois) ni pour une ville hors d'une carte ; sinon trois lectures (la carte,
 * les villes du monde, le calendrier), à l'arrivée dans une ville.
 */
export async function connaitreLesDelais(supabase: TypedClient, p: { worldId: string; scene: SceneState }): Promise<SceneState> {
  const life = p.scene.life;
  const cityId = life && life.locationId === p.scene.locationId ? life.cityId : undefined;
  const siteId = life?.settlement.siteId;
  const week = weekOfDay(p.scene.time.day);
  if (!cityId || !siteId || !delaisPerimes(p.scene.delaisDeNouvelles, cityId, week)) return p.scene;
  const [carte, villes, calendrier] = await Promise.all([lireLaCarte(supabase, p.worldId), listBlocksOfTypeForWorld(supabase, p.worldId, "settlement"), getCalendar(supabase, p.worldId)]);
  if (!carte) return p.scene;
  const date = sceneCalendarDate(p.scene.time.day, calendrier);
  const pages = new Map<string, { id: string; nom: string }>();
  // V4-344 : les capitales qui s'écrivent de mage à mage, là où le savoir vit et où la loi admet la magie.
  const capitales = new Set(carte.map.world.states.map((s) => s.capitalSiteId));
  const mages = new Set<string>();
  for (const b of villes) {
    const lu = zSettlementBlockData.safeParse(b.data);
    if (!lu.success || !lu.data.siteId) continue;
    pages.set(lu.data.siteId, { id: b.entity_id, nom: b.entity_name ?? "" });
    if (capitales.has(lu.data.siteId) && magieCouranteDeLaVille(lu.data)) mages.add(lu.data.siteId);
  }
  const parSite = heuresDesNouvelles(carte.map.world, siteId, { hiver: date !== null && seasonOfDate(date, calendrier) === "winter", resume: carte.map.history ?? null, mages });
  const heures: Record<string, number | null> = {};
  for (const [site, page] of pages) heures[page.id] = parSite.get(site) ?? null;
  // V4-325 : d'où partent les nouvelles du trône, et où tombe l'année, pour savoir quand un trouble de l'année arrive ici.
  const capitale = capitaleDuMaitre(carte.map.history ?? null, siteId);
  const annee = anneeDesNouvelles(p.scene.time.day, calendrier);
  const parole = paroleDeLaScene(p.scene) ? quiPartageLePouvoir(carte.map.history ?? null, siteId, pages, annee?.an ?? null) : null;
  return { ...p.scene, delaisDeNouvelles: { cityId, week, heures, ...(capitale ? { trone: parSite.get(capitale.capitalSiteId) ?? null } : {}), ...(annee ? { annee } : {}), ...(parole ? { parole } : {}) } };
}

const VILLES_D_UN_ETAT_MAX = 500;
/**
 * V4-347 — au réglage `parole` vivant : les villes du même État, et celles qui
 * viennent de changer de maître (l'an passé ou celui-ci). Celles qui touchent
 * notre État d'abord ; le reste, d'après la distance, se règle à l'arrivée.
 */
function quiPartageLePouvoir(resume: HistorySummary | null, siteId: string, pages: ReadonlyMap<string, { id: string; nom: string }>, an: number | null): NonNullable<DelaisDeNouvelles["parole"]> {
  const maitres = new Map((resume?.towns ?? []).map((t) => [t[0], villeDuResume(t).masters.at(-1)?.[1] ?? null]));
  const nous = maitres.get(siteId) ?? null;
  const memeEtat = nous === null ? [] : [...pages].flatMap(([site, page]) => (maitres.get(site) === nous ? [page.id] : []));
  const defaites = (an === null ? [] : defaitesRecentes(resume, an - 1)).flatMap((d) => {
    const page = pages.get(d.siteId);
    return page && page.nom && d.siteId !== siteId ? [{ cityId: page.id, ville: page.nom.slice(0, 120), an: d.an, vainqueur: d.vainqueur, perdue: d.perd === nous, gagnee: d.gagne === nous }] : [];
  });
  const lesNotres = (d: (typeof defaites)[number]) => (d.perdue || d.gagnee ? 0 : 1);
  return { memeEtat: memeEtat.slice(0, VILLES_D_UN_ETAT_MAX), defaites: defaites.sort((a, b) => lesNotres(a) - lesNotres(b)).slice(0, DEFAITES_GARDEES) };
}

/** Ce que retient un présent à qui le personnage apprend quelque chose : un service pour une alerte, de l'intérêt pour le reste. */
const SOUVENIR_UTILE = { trust_distrust: 6, friendship_hostility: 4, respect_contempt: 3 } as const;
const SOUVENIR_CURIEUX = { friendship_hostility: 2, interest_indifference: 4 } as const;

/**
 * V4-46 — Le personnage annonce ici une nouvelle que la route n'a pas encore
 * apportée. Le moteur le reconnaît dans sa phrase, parmi ce que le personnage
 * sait vraiment : la ville la sait désormais, les présents lui en savent gré,
 * et le service rendu devient un haut fait que la ville raconte.
 *
 * V4-347 : là où le pouvoir tait ce sujet, quelqu'un qui écoute et ne lui fait
 * pas confiance peut le dénoncer (`risqueDeDire`, dé du serveur) ; il l'apprend
 * alors à ses dépens. Répéter ici ce qu'on lui a confié ici court le même risque,
 * quand sa phrase nomme la ville.
 *
 * Tout est lié au tour : « Annuler ce tour » le défait. Coût : rien sans
 * nouvelle annoncée ; sinon le haut fait (`ecrireHautsFaits`) et un souvenir
 * par présent du wiki.
 */
export async function annoncerLaNouvelle(
  supabase: TypedClient,
  p: { scene: SceneState; texte: string; worldId: string; campaignId: string; callerId: string; pcEntityId: string; pcName: string; sessionEventId: string | null }
): Promise<{ scene: SceneState; fait: string; suite?: string } | null> {
  const { scene } = p;
  const cityId = scene.life && scene.life.locationId === scene.locationId ? (scene.life.cityId ?? null) : null;
  if (!cityId || scene.activeCombatId || !p.sessionEventId) return null;
  const heure = scene.time.day * 24 + scene.time.hour;
  const parole = paroleDeLaScene(scene);
  const enAvance = enAvanceIci(scene, parole);
  const confiees = (scene.nouvellesSues ?? []).filter((n) => sujetTuIci(parole, n) !== null && nommeLaVille(p.texte, n.ville) && !enAvance.some((e) => e.nouvelle.id === n.id)).map((nouvelle) => ({ nouvelle, dans: 0 }));
  const dite = nouvelleAnnoncee(p.texte, [...enAvance, ...confiees]);
  if (!dite) return null;
  const autour = presentsIci(scene).map((x) => x.entityId).filter((id) => id !== p.pcEntityId);
  // V4-383 : avec les mains, la nouvelle ne va qu'à qui les lit, et personne d'autre ne l'entend.
  const signes = enSignes(p.texte) && pageDesLangues(scene) !== null && connaitLaSecrete(scene.langues?.[p.pcEntityId], "common-sign");
  const lignes = signes && autour.length > 0 ? new Map((await listBlocksByTypeForEntities(supabase, autour, "statblock")).map((b) => [b.entity_id, zStatblockBlockData.safeParse(b.data).data?.languages])) : null;
  const presents = signes ? autour.filter((id) => comprendLesSignes({ id, langues: lignes?.get(id) })) : autour;
  const figurants = signes ? 0 : esquissesIci(scene).length;
  if (presents.length + figurants === 0) return signes && autour.length > 0 ? { scene, fait: dire({ sorte: "note", texte: SIGNES_FR.incompris }) } : null;

  const { nouvelle } = dite;
  const denonce = signes ? null : await etreDenonce(supabase, { ...p, parole, sujet: sujetTuIci(parole, nouvelle), presents, figurants });
  // Ce qu'on sait déjà ici : aucun service rendu, seulement le risque.
  if (dite.dans === 0) return denonce ? { scene: denonce.scene, fait: denonce.fait } : null;
  const quoi = (eventTypeOf(nouvelle.key)?.label ?? "un événement").toLowerCase();
  const utile = nouvelleUtile(nouvelle.key);
  await ecrireHautsFaits(
    supabase,
    { worldId: p.worldId, campaignId: p.campaignId, sessionEventId: p.sessionEventId, callerId: p.callerId, pcEntityId: p.pcEntityId, pcName: p.pcName, placeId: scene.locationId, hour: heure, presentIds: presents, anonymousWitnesses: figurants },
    [{ kind: "service_rendu", gravity: utile ? "notable" : "mineur", victimId: null, victimeTemoin: true, phrase: `a apporté avant tout le monde la nouvelle de ${nouvelle.ville} (${quoi})` }]
  );
  for (const npcId of presents) {
    const r = await addAttitudeEvent(supabase, {
      sourceEntityId: npcId,
      targetEntityId: p.pcEntityId,
      summary: `Lui a appris ce qui s'est passé à ${nouvelle.ville} (${quoi}).`.slice(0, 300),
      deltas: utile ? SOUVENIR_UTILE : SOUVENIR_CURIEUX,
      occurredAtIngame: null,
      origin: "system",
      sessionEventId: p.sessionEventId,
    });
    if (!r.ok) console.error("Souvenir d'une nouvelle annoncée non écrit", npcId, r.reason);
  }
  return { ...(denonce ? { suite: denonce.fait } : signes ? { suite: dire({ sorte: "note", texte: SIGNES_FR.aCouvert }) } : {}), scene: { ...(denonce?.scene ?? scene), nouvellesSues: marquerLAnnonce(scene.nouvellesSues ?? [], nouvelle.id, cityId) }, fait: dire({ sorte: "nouvelle_annoncee", moyen: { cle: nouvelle.key, nom: nouvelle.ville }, texte: phraseDeLAnnonce(nouvelle) }) };
}

/** Le lien de confiance à partir duquel on ne dénonce pas. */
const CONFIANCE_QUI_SE_TAIT = 10;

/** V4-347 — quelqu'un l'a-t-il répété à la garde ? `null` : non, ou le sujet n'est pas interdit. Coût : une lecture des attitudes, quand il y a un risque. */
export async function etreDenonce(
  supabase: TypedClient,
  p: { scene: SceneState; campaignId: string; pcEntityId: string; sessionEventId: string | null; parole: ParoleDIci | null; sujet: SujetInterdit | null; presents: readonly string[]; figurants: number }
): Promise<{ scene: SceneState; fait: string } | null> {
  if (!p.parole || p.sujet === null || risqueDeDire(p.parole, p.sujet, "market", 1) === 0) return null;
  const attitudes = await listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: [...p.presents], targetEntityId: p.pcEntityId });
  const surs = attitudes.filter((a) => (axesDepuisJson(a.axes)?.trust_distrust ?? 0) >= CONFIANCE_QUI_SE_TAIT).length;
  const tous = p.presents.length + p.figurants;
  if (serverRng.nextInt(1_000) / 1_000 >= risqueDeDire(p.parole, p.sujet, "market", (tous - surs) / tous)) return null;
  const pris = await prisDansLOmbre(supabase, { campaignId: p.campaignId, pcEntityId: p.pcEntityId, sessionEventId: p.sessionEventId, scene: p.scene, delit: "sedition", grave: false });
  return pris.poursuivi ? { scene: pris.scene, fait: dire({ sorte: "note", texte: `Quelqu'un est allé le répéter à la garde : ici, on ne parle pas de ce sujet (${SUJET_TU_FR[p.sujet]}). C'est de la sédition.` }) } : null;
}

/** V4-347 — ce que l'écran rappelle avant que le personnage parle : ce qu'il sait, et qu'il sait interdit ici. `connue` : il a appris que la sédition s'y punit. */
export function aTaireIci(scene: SceneState, connue: boolean): { ville: string; sujet: SujetInterdit; surveille: boolean }[] {
  const parole = connue ? paroleDeLaScene(scene) : null;
  if (!parole) return [];
  const vus = new Set<string>();
  return (scene.nouvellesSues ?? []).flatMap((n) => {
    const sujet = sujetTuIci(parole, n);
    if (sujet === null || vus.has(`${n.cityId}|${sujet}`)) return [];
    vus.add(`${n.cityId}|${sujet}`);
    return [{ ville: n.ville, sujet, surveille: parole.regime.watch !== "none" }];
  });
}
/** Faut-il lire si la loi est connue ? Seulement quand il sait quelque chose qui se tait ici. */
export const saitUnSujetTu = (scene: SceneState): boolean => aTaireIci(scene, true).length > 0;
