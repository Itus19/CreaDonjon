import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { derobesDuTour, gestesDuTour, jetDuTour, unGesteALire, type GesteDuTour, type SituationDuGeste, type TemoinDuGeste } from "@/src/core/psyche/gestesDuTour";
import { SOUVENIR_ANNULE_PREFIXE } from "@/src/core/psyche/ressentiDuGeste";
import { intrigueServie, peutServir } from "@/src/core/intrigues/contact";
import type { SceneState } from "@/src/core/rules/scene";
import { esquissesIci, presentsIci } from "@/src/core/rules/scenePresence";
import { zIntrigueBlockData } from "@/src/core/schemas/blocks/intrigue";
import { zRuntimeState } from "@/src/core/schemas/runtimeState";
import { listBlocksOfTypeForWorld } from "@/src/server/repos/blocks";
import { listCombatParticipants } from "@/src/server/repos/combats";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listAttitudeEvents } from "@/src/server/repos/psyche";
import { listRuntimeStatesForCampaign } from "@/src/server/repos/runtimeState";
import { getSessionEventById, listRecentEventsByKinds } from "@/src/server/repos/sessions";
import { ecrireHautsFaits, nombreDeTemoins } from "@/src/server/services/hautsFaits";
import { aiderIntrigue } from "@/src/server/services/intrigues";
import type { ActeVu } from "@/src/server/services/justice";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { appliquerRessentis } from "@/src/server/services/ressentiDuGeste";
import { knownAsByTarget } from "@/src/server/services/turnContext";

type TypedClient = SupabaseClient<Database>;

/** Ces états empêchent de voir ce qui se passe. */
const NE_VOIT_RIEN = new Set(["unconscious", "petrified"]);
const RETENU = new Set(["restrained", "grappled", "paralyzed"]);
/** Les tours relus pour savoir qui reprend « lui ». */
const TOURS_RELUS = 4;

export interface ParamsDesGestes {
  worldId: string;
  campaignId: string;
  sessionEventId: string;
  callerId: string;
  pcEntityId: string;
  pcName: string;
  scene: SceneState;
  /** Vide pour un jet qui reprend une phrase déjà lue (dégâts, initiative). */
  phrase: string;
  /** Le détail journalisé du tour : le jet, l'échange. */
  detail: Record<string, unknown>;
  /** Les points de vie rendus pendant ce tour (`participant:<id>`, ou l'entité). */
  soins: readonly { who: string; from: number }[];
}

export interface GestesRetenus {
  gestes: number;
  /** V4-47 — les actes notables et leurs témoins, que la loi du lieu jugera. */
  actes: ActeVu[];
  /** V4-274 — ce qu'il vient de prendre sans être vu. */
  derobes?: { id: string; objet: string | null }[];
}

const RIEN: GestesRetenus = { gestes: 0, actes: [] };

/**
 * V4-23 (ADR 0148, point 8) — Ce que les gestes du personnage changent chez les
 * présents, décidé par le moteur avant le récit : le souvenir (« Ce qui a
 * changé son attitude ») et, pour un acte notable, le haut fait et ses témoins.
 * Tout est lié à l'événement du tour : « Annuler ce tour » le défait.
 *
 * Appelé par la boucle du tour, donc aussi pour un jet encaissé : c'est là que
 * se décide une menace ou un vol.
 *
 * Coût (docs/QUOTAS.md) : rien pour une phrase sans geste. Sinon les noms, les
 * surnoms et l'état des présents, plus les lignes du combat s'il y en a un ;
 * les derniers tours seulement quand plusieurs personnes sont là ; puis les
 * écritures du souvenir et du haut fait.
 */
export async function retenirLesGestes(supabase: TypedClient, p: ParamsDesGestes): Promise<GestesRetenus> {
  const soinsDAutrui = p.soins.filter((s) => s.who !== p.pcEntityId);
  if (!unGesteALire(p.phrase, soinsDAutrui.length)) return RIEN;
  if (!(await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.callerId }))) return RIEN;

  const { scene } = p;
  const ids = [...new Set(presentsIci(scene).map((x) => x.entityId))].filter((id) => id !== p.pcEntityId);
  const esquisses = esquissesIci(scene);
  if (ids.length + esquisses.length === 0 && !unGesteALire(p.phrase, 0)) return RIEN;

  const [entites, surnoms, etats, lignes] = await Promise.all([
    ids.length > 0 ? listEntitiesByIds(supabase, ids) : [],
    ids.length > 0 ? knownAsByTarget(supabase, p.pcEntityId) : new Map<string, string>(),
    ids.length > 0 ? listRuntimeStatesForCampaign(supabase, { campaignId: p.campaignId, entityIds: ids }) : [],
    scene.activeCombatId ? listCombatParticipants(supabase, scene.activeCombatId) : [],
  ]);
  const assommes = new Set((scene.assommes ?? []).map((a) => a.entityId));
  const presents: TemoinDuGeste[] = [
    ...entites.map((e): TemoinDuGeste => {
      const etat = zRuntimeState.safeParse(etats.find((x) => x.entity_id === e.id)?.state).data;
      const ligne = lignes.find((l) => l.entity_id === e.id);
      const conditions = [...(etat?.conditions ?? []), ...(Array.isArray(ligne?.conditions) ? ligne.conditions.filter((c): c is string => typeof c === "string") : [])];
      const aTerre = assommes.has(e.id) || ligne?.hp_current === 0;
      const esprit = scene.combatMinds?.esprits[e.id]?.etat;
      return {
        id: e.id,
        noms: [...new Set([surnoms.get(e.id) ?? e.name, e.name])],
        fiche: true,
        eveille: !aTerre && !conditions.some((c) => NE_VOIT_RIEN.has(c)),
        entrave: conditions.some((c) => RETENU.has(c)),
        vaincu: aTerre || esprit === "rendu" || esprit === "fuite",
      };
    }),
    ...esquisses.map((s): TemoinDuGeste => ({ id: s.id, noms: [s.name], fiche: false, eveille: true, entrave: false, vaincu: false })),
  ];

  const entiteDe = (who: string) => (who.startsWith("participant:") ? (lignes.find((l) => `participant:${l.id}` === who)?.entity_id ?? null) : who);
  const jet = jetDuTour(p.detail, p.phrase);
  const echange = p.detail.trade as { direction?: unknown; status?: unknown } | undefined;
  const situation: SituationDuGeste = {
    phrase: p.phrase,
    presents,
    precedentes: p.phrase !== "" && presents.length > 1 ? await phrasesPrecedentes(supabase, p.sessionEventId) : [],
    jet: jet && { ...jet, cibleId: jet.cibleId === null ? null : entiteDe(jet.cibleId) },
    don: echange?.direction === "give" && echange.status === "settled",
    enCombat: scene.activeCombatId !== null,
    soins: soinsDAutrui.flatMap((s) => {
      const id = entiteDe(s.who);
      return id === null ? [] : [{ id, de: s.from }];
    }),
  };

  const gestes: GesteDuTour[] = [];
  for (const g of gestesDuTour(situation)) if (!(g.uneFois && (await dejaFait(supabase, p, g)))) gestes.push(g);
  const derobes = derobesDuTour(situation);
  if (gestes.length === 0) return derobes.length === 0 ? RIEN : { ...RIEN, derobes };

  const eveilles = presents.filter((x) => x.eveille);
  await appliquerRessentis(supabase, {
    worldId: p.worldId,
    campaignId: p.campaignId,
    sessionId: await seanceDe(supabase, p.sessionEventId),
    sessionEventId: p.sessionEventId,
    callerId: p.callerId,
    pcEntityId: p.pcEntityId,
    propositions: gestes.flatMap((g) => g.ressentis),
    presentIds: eveilles.filter((x) => x.fiche).map((x) => x.id),
  });
  const ou = {
    worldId: p.worldId,
    campaignId: p.campaignId,
    sessionEventId: p.sessionEventId,
    callerId: p.callerId,
    pcEntityId: p.pcEntityId,
    pcName: p.pcName,
    placeId: scene.locationId,
    hour: scene.time.day * 24 + scene.time.hour,
    presentIds: eveilles.filter((x) => x.fiche).map((x) => x.id),
    anonymousWitnesses: esquisses.length,
  };
  const faits = gestes.flatMap((g) => (g.hautFait ? [{ ...g.hautFait, victimeTemoin: true }] : []));
  await ecrireHautsFaits(supabase, ou, faits);
  await servirUneIntrigue(supabase, p, gestes);
  return { gestes: gestes.length, ...(derobes.length > 0 ? { derobes } : {}), actes: faits.map((f) => ({ kind: f.kind, gravity: f.gravity, temoins: nombreDeTemoins(ou, f), victimId: f.victimId })) };
}

/**
 * V4-24 — Aider qui mène une intrigue touchée, ou nuire à qui elle vise, la fait
 * avancer plus tôt : le moteur le lit sur le geste et sa cible. Secret du MJ,
 * rien n'en est dit. Coût : une lecture, seulement pour un geste qui peut servir.
 */
async function servirUneIntrigue(supabase: TypedClient, p: ParamsDesGestes, gestes: readonly GesteDuTour[]): Promise<void> {
  if (!peutServir(gestes)) return;
  try {
    const intrigues = (await listBlocksOfTypeForWorld(supabase, p.worldId, "intrigue")).flatMap((b) => zIntrigueBlockData.safeParse(b.data).data ?? []);
    const seed = intrigueServie(intrigues, gestes);
    if (seed !== null) await aiderIntrigue(supabase, { worldId: p.worldId, campaignId: p.campaignId, callerId: p.callerId, seed, sessionId: await seanceDe(supabase, p.sessionEventId) });
  } catch (erreur) {
    console.error("Intrigue impossible à servir", erreur);
  }
}

/** Rendre deux fois la même bourse ne rapproche pas deux fois : la même cause, déjà en mémoire et pas annulée. */
async function dejaFait(supabase: TypedClient, p: ParamsDesGestes, g: GesteDuTour): Promise<boolean> {
  const premier = g.ressentis[0];
  if (!premier) return false;
  const souvenirs = await listAttitudeEvents(supabase, { campaignId: p.campaignId, sourceEntityId: premier.npcId, targetEntityId: p.pcEntityId });
  const fois = (resume: string) => souvenirs.filter((s) => s.summary === resume).length;
  return fois(premier.cause) > fois(`${SOUVENIR_ANNULE_PREFIXE}${premier.cause}`);
}

export async function seanceDe(supabase: TypedClient, eventId: string): Promise<string> {
  const event = await getSessionEventById(supabase, eventId);
  if (!event) throw new Error(`Événement du tour introuvable : ${eventId}`);
  return event.session_id;
}

/** Les dernières phrases de la personne qui joue, avant ce tour, la plus récente d'abord. */
export async function phrasesPrecedentes(supabase: TypedClient, eventId: string): Promise<string[]> {
  const events = await listRecentEventsByKinds(supabase, await seanceDe(supabase, eventId), ["player_action", "roll"], TOURS_RELUS + 1);
  return events
    .filter((e) => e.id !== eventId && e.actor === "player")
    .flatMap((e) => {
      const text = (e.payload as { intent?: { text?: unknown } } | null)?.intent?.text;
      return typeof text === "string" ? [text] : [];
    });
}
