import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.1-149 — Les colonnes d'un événement, et ses chiffres du MJ
 * (`session_event_gm_details`) quand l'appelant a le droit de les lire : la
 * RLS rend `null` à un joueur. Une seule requête (ressource imbriquée).
 */
const EVENT_WITH_GM_DETAILS = "id, session_id, seq, kind, actor, actor_user_id, payload, created_at, session_event_gm_details(payload)";

type EventWithGmDetails = SessionEventRow & { session_event_gm_details: { payload: Json } | { payload: Json }[] | null };

/** Les chiffres du MJ recouvrent les phrases des joueurs, clé par clé ; sans eux, l'événement tel que les joueurs le lisent. */
function mergeGmDetails(row: EventWithGmDetails): SessionEventRow {
  const { session_event_gm_details: details, ...event } = row;
  const one = Array.isArray(details) ? details[0] : details;
  const extra = one?.payload;
  if (!extra || typeof extra !== "object" || Array.isArray(extra)) return event;
  const base = event.payload && typeof event.payload === "object" && !Array.isArray(event.payload) ? event.payload : {};
  return { ...event, payload: { ...base, ...extra } };
}

export interface SessionRow {
  id: string;
  campaign_id: string;
  title: string | null;
  summary: string | null;
  started_at: string;
  ended_at: string | null;
}

/** V3.1-91 — La dernière séance d'une campagne (la plus récemment ouverte) ; `null` sans séance. */
export async function getLatestSessionForCampaign(supabase: TypedClient, campaignId: string): Promise<SessionRow | null> {
  const { data, error } = await supabase
    .from("sessions")
    .select("id, campaign_id, title, summary, started_at, ended_at")
    .eq("campaign_id", campaignId)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function getSessionById(supabase: TypedClient, id: string): Promise<SessionRow | null> {
  const { data, error } = await supabase
    .from("sessions")
    .select("id, campaign_id, title, summary, started_at, ended_at")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** Le resume glissant d'une session (docs/SCHEMA.md §12) est modifie ici seulement — jamais copie dans un bloc de wiki (V2-H4, `session_log`). */
export async function updateSessionSummary(supabase: TypedClient, id: string, summary: string): Promise<SessionRow> {
  const { data, error } = await supabase
    .from("sessions")
    .update({ summary })
    .eq("id", id)
    .select("id, campaign_id, title, summary, started_at, ended_at")
    .single();
  if (error) throw new Error(error.message);
  return data;
}

/** Le fil d'une session, du plus ancien au plus recent — l'ordre naturel d'un journal, oppose a `session_events_session_idx` (seq desc) qui sert le cas "dernier evenement d'abord" (annulation). */
export async function listSessionEvents(supabase: TypedClient, sessionId: string): Promise<SessionEventRow[]> {
  const { data, error } = await supabase
    .from("session_events")
    .select(EVENT_WITH_GM_DETAILS)
    .eq("session_id", sessionId)
    .order("seq", { ascending: true });
  if (error) throw new Error(error.message);
  return (data as unknown as EventWithGmDetails[]).map(mergeGmDetails);
}

/**
 * V3.2-244 — Le fil d'une session à partir de `depuis` (inclus) : la relecture du
 * fil ne transporte que la fin de la partie, pas toute la session. À côté de
 * `listSessionEvents`, qu'on ne change pas pour ses autres appelants.
 */
export async function listSessionEventsDepuis(supabase: TypedClient, sessionId: string, depuis: number): Promise<SessionEventRow[]> {
  const { data, error } = await supabase
    .from("session_events")
    .select(EVENT_WITH_GM_DETAILS)
    .eq("session_id", sessionId)
    .gte("seq", depuis)
    .order("seq", { ascending: true });
  if (error) throw new Error(error.message);
  return (data as unknown as EventWithGmDetails[]).map(mergeGmDetails);
}

/**
 * V3.2-244 — Le `seq` du dernier début de tour de la personne (action ou jet) à
 * `seq` ≤ `avantOuA` ; `null` s'il n'y en a pas. Même définition d'un début de
 * tour que `summarizeTurns` (`src/core/rules/turnSummary.ts`) : la relecture
 * part d'un début de tour pour que la ligne du tour se recalcule entière.
 */
export async function debutDeTourJusqua(supabase: TypedClient, sessionId: string, avantOuA: number): Promise<number | null> {
  const { data, error } = await supabase
    .from("session_events")
    .select("seq")
    .eq("session_id", sessionId)
    .eq("actor", "player")
    .in("kind", ["player_action", "roll"])
    .lte("seq", avantOuA)
    .order("seq", { ascending: false })
    .limit(1);
  if (error) throw new Error(error.message);
  return data[0]?.seq ?? null;
}

/**
 * V3-B4 — Les `limit` evenements les plus recents d'UN type, plus recent
 * en tete. Filtre et borne cote requete plutot que de relire
 * `listSessionEvents` (tout le fil) et filtrer en memoire — une session
 * grandit sans borne au fil des seances, et ce n'est PAS le cas d'une
 * table de plus de cinq lignes (règle des trois) : c'est la meme requete
 * qu'on rappellera a chaque tour, tant que la partie dure.
 */
export async function listRecentEventsByKind(supabase: TypedClient, sessionId: string, kind: string, limit: number): Promise<SessionEventRow[]> {
  const { data, error } = await supabase
    .from("session_events")
    .select("id, session_id, seq, kind, actor, actor_user_id, payload, created_at")
    .eq("session_id", sessionId)
    .eq("kind", kind)
    .order("seq", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return data;
}

/**
 * V4-311 — Les tournures des derniers textes du moteur, du plus récent au plus
 * ancien : seulement ces champs, jamais le texte ni les faits (docs/QUOTAS.md Q1).
 */
export async function listTracesDesTextes(supabase: TypedClient, sessionId: string, source: string, limit: number): Promise<{ tournures: unknown; passage: unknown; gestes: unknown; replique: unknown }[]> {
  const { data, error } = await supabase
    .from("session_events")
    .select("tournures:payload->scene->tournures, passage:payload->scene->passage, gestes:payload->scene->gestes, replique:payload->conversation->tournure")
    .eq("session_id", sessionId)
    .eq("kind", "rule_application")
    .eq("payload->>source", source)
    .order("seq", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return data;
}

/** V4-322 — Le dernier événement d'une partie : une ligne sans contenu, pour savoir depuis quand personne n'y a joué. */
export async function dernierEvenementDeLaPartie(supabase: TypedClient, campaignId: string): Promise<{ sessionId: string; ecritLe: string } | null> {
  const { data, error } = await supabase
    .from("session_events")
    .select("session_id, created_at, sessions!inner(campaign_id)")
    .eq("sessions.campaign_id", campaignId)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) throw new Error(error.message);
  const ligne = data[0];
  return ligne ? { sessionId: ligne.session_id, ecritLe: ligne.created_at } : null;
}

/** V4-322 — Ce qu'un récapitulatif relit d'un événement (`lireLEvenement`). */
export interface LigneVecue {
  id: string;
  seq: number;
  created_at: string;
  temps: unknown;
  lieu: unknown;
  combat: unknown;
  presents: unknown;
  bourse: unknown;
  types: unknown;
  annule: unknown;
}

/**
 * V4-322 — Les événements qui disent ce qui s'est passé (débuts de tour, faits typés, annulations), du plus récent au
 * plus ancien, avant `avant` (un `seq`, exclu). Seulement ces champs : ni les textes, ni les états relevés, qui pèsent
 * l'essentiel d'un événement (docs/QUOTAS.md Q1).
 */
export async function listEvenementsVecus(supabase: TypedClient, sessionId: string, p: { avant: number | null; limit: number }): Promise<LigneVecue[]> {
  let requete = supabase
    .from("session_events")
    .select(
      "id, seq, created_at, temps:payload->undo_before->scene->time, lieu:payload->undo_before->scene->locationId, combat:payload->undo_before->scene->activeCombatId, presents:payload->undo_before->scene->present, bourse:payload->undo_before->inventory->currency, types:payload->types, annule:payload->undo_turn->event_ids"
    )
    .eq("session_id", sessionId)
    .or("payload->undo_before.not.is.null,payload->types.not.is.null,payload->undo_turn.not.is.null");
  if (p.avant !== null) requete = requete.lt("seq", p.avant);
  const { data, error } = await requete.order("seq", { ascending: false }).limit(p.limit);
  if (error) throw new Error(error.message);
  return data;
}

/** Comme `listRecentEventsByKind`, pour plusieurs sortes en UNE requête : la narration solo relit ses narrations, les actions du joueur et les annulations d'un coup (docs/QUOTAS.md Q1). */
export async function listRecentEventsByKinds(supabase: TypedClient, sessionId: string, kinds: string[], limit: number): Promise<SessionEventRow[]> {
  const { data, error } = await supabase
    .from("session_events")
    .select("id, session_id, seq, kind, actor, actor_user_id, payload, created_at")
    .eq("session_id", sessionId)
    .in("kind", kinds)
    .order("seq", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return data;
}

/**
 * V4-17 — Le temps qu'ont pris les derniers récits de CE compte, toutes parties
 * confondues, du plus récent au plus ancien (`payload.mesure`, écrit par
 * `mesureDuRecit`) ; `null` pour un récit d'avant V4-17. Seul ce champ du
 * payload est lu (index `session_events_actor_user_id_fk_idx`).
 */
export async function listMesuresDesRecits(supabase: TypedClient, userId: string, limit: number): Promise<unknown[]> {
  const { data, error } = await supabase
    .from("session_events")
    .select("mesure:payload->mesure")
    .eq("actor_user_id", userId)
    .eq("kind", "narration")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return data.map((ligne) => ligne.mesure);
}

export async function getSessionEventById(supabase: TypedClient, id: string): Promise<SessionEventRow | null> {
  const { data, error } = await supabase
    .from("session_events")
    .select(EVENT_WITH_GM_DETAILS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mergeGmDetails(data as unknown as EventWithGmDetails) : null;
}

/** V3-B4 — « raconter autrement » retrouve l'application d'un tour passe par SON `payload.from_event`, exactement comme `rule_application` s'y rattache deja lui-meme. `maybeSingle` : un jet sans aucun effet applique (V3-B2, `if (applied.changes.length > 0)`) n'a legitimement aucune ligne a trouver. */
export async function findEventByFromEvent(supabase: TypedClient, sessionId: string, kind: string, fromEventId: string): Promise<SessionEventRow | null> {
  const { data, error } = await supabase
    .from("session_events")
    .select(EVENT_WITH_GM_DETAILS)
    .eq("session_id", sessionId)
    .eq("kind", kind)
    .eq("payload->>from_event", fromEventId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mergeGmDetails(data as unknown as EventWithGmDetails) : null;
}

/** V4-21 — L'événement qu'un tour a fait naître sous un autre nom que `from_event` (`payload.du_tour`) : un au plus. */
export async function findEventDuTour(supabase: TypedClient, sessionId: string, kind: string, eventId: string): Promise<{ payload: Json } | null> {
  const { data, error } = await supabase.from("session_events").select("payload").eq("session_id", sessionId).eq("kind", kind).eq("payload->>du_tour", eventId).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** V4-242 — L'événement qui garde les faits des suites d'un tour (`payload.suites_de`) : un au plus. */
export async function findEventSuitesDuTour(supabase: TypedClient, sessionId: string, eventId: string): Promise<{ payload: Json } | null> {
  const { data, error } = await supabase.from("session_events").select("payload").eq("session_id", sessionId).eq("kind", "rule_application").eq("payload->>suites_de", eventId).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** V4-18 — Les récits déjà écrits d'un tour, et s'ils ont été coupés en route (`payload.coupe`). Deux ou trois lignes au plus. */
export async function listRecitsDuTour(supabase: TypedClient, sessionId: string, fromEventId: string): Promise<{ coupe: boolean }[]> {
  const { data, error } = await supabase
    .from("session_events")
    .select("coupe:payload->>coupe")
    .eq("session_id", sessionId)
    .eq("kind", "narration")
    .eq("payload->>from_event", fromEventId);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ coupe: (r as { coupe: string | null }).coupe !== null }));
}

/**
 * V3-C2 — Les esquisses deja tirees sous ce nom (`payload.source === "sketch"`,
 * ecrit par `sceneSketches.ts`), pour detecter « une esquisse apparait dans
 * une deuxieme scene » : le nom filtre directement en base plutot que de
 * relire tout le fil et parser chaque payload en memoire.
 */
export async function listSketchAppearancesByName(supabase: TypedClient, sessionId: string, name: string): Promise<{ locationId: string }[]> {
  const { data, error } = await supabase
    .from("session_events")
    .select("payload")
    .eq("session_id", sessionId)
    .eq("kind", "world_update")
    .eq("payload->>source", "sketch")
    .eq("payload->>name", name);
  if (error) throw new Error(error.message);
  return data
    .map((row) => (row.payload as { location_id?: unknown } | null)?.location_id)
    .filter((id): id is string => typeof id === "string")
    .map((locationId) => ({ locationId }));
}

/** V3-C5 — Les identifiants seuls, pour borner une requete ailleurs (`ai_proposals.session_event_id IN (...)`) sans relire chaque `payload`. */
export async function listSessionEventIds(supabase: TypedClient, sessionId: string): Promise<string[]> {
  const { data, error } = await supabase.from("session_events").select("id").eq("session_id", sessionId);
  if (error) throw new Error(error.message);
  return data.map((r) => r.id);
}

/** La session la plus recente sans `ended_at` — `null` si aucune n'est ouverte (SCHEMA.md §12 : `ended_at` marque la fin). */
export async function getOpenSessionForCampaign(supabase: TypedClient, campaignId: string): Promise<SessionRow | null> {
  const { data, error } = await supabase
    .from("sessions")
    .select("id, campaign_id, title, summary, started_at, ended_at")
    .eq("campaign_id", campaignId)
    .is("ended_at", null)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function createSession(supabase: TypedClient, campaignId: string): Promise<SessionRow> {
  const { data, error } = await supabase
    .from("sessions")
    .insert({ campaign_id: campaignId })
    .select("id, campaign_id, title, summary, started_at, ended_at")
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export interface SessionEventRow {
  id: string;
  session_id: string;
  seq: number;
  kind: string;
  actor: string;
  actor_user_id: string | null;
  payload: Json;
  created_at: string;
}

/** Prochain `seq` d'une session (SCHEMA.md §12 : journal en ajout seul, unique(session_id, seq)). 1 si la session n'a encore aucun evenement. */
export async function nextEventSeq(supabase: TypedClient, sessionId: string): Promise<number> {
  // V3.1-149 : compté sur TOUS les événements (fonction de la base) — un joueur ne lit pas ceux du combat.
  const { data, error } = await supabase.rpc("next_session_event_seq", { p_session: sessionId });
  if (error) throw new Error(error.message);
  return data;
}

/**
 * Ajoute un evenement au journal — jamais de mise a jour ni de suppression
 * ici (specs/wiki-blocs.md §4.5) : annuler un tour ecrit un evenement de
 * compensation, ne retouche jamais un evenement passe.
 */
/** V4-166 : la base refuse cet événement à qui l'écrit (RLS, code 42501) : une joueuse ne journalise au combat que la ligne qu'elle joue. */
export class EvenementRefuse extends Error {}

export async function insertSessionEvent(
  supabase: TypedClient,
  params: {
    sessionId: string;
    seq: number;
    kind: string;
    actor: string;
    actorUserId: string | null;
    payload: Json;
    /**
     * V3.1-149 : les chiffres réservés au MJ (CA, PV, changements bruts),
     * écrits à part ; `payload` ne porte alors que ce que les joueurs lisent.
     * Seul un administrateur du monde peut les écrire.
     */
    gmDetails?: Json;
    /** ADR 0103 : nul ou absent = toute la table ; une liste = ces joueurs ; vide = le MJ seul (filtré par la RLS). */
    visibleTo?: string[] | null;
  }
): Promise<SessionEventRow> {
  const { data, error } = await supabase
    .from("session_events")
    .insert({
      session_id: params.sessionId,
      seq: params.seq,
      kind: params.kind,
      actor: params.actor,
      actor_user_id: params.actorUserId,
      payload: params.payload,
      ...(params.visibleTo !== undefined ? { visible_to: params.visibleTo } : {}),
    })
    .select("id, session_id, seq, kind, actor, actor_user_id, payload, created_at")
    .single();
  if (error) throw error.code === "42501" ? new EvenementRefuse(error.message) : new Error(error.message);
  if (params.gmDetails === undefined) return data;
  const { error: detailsError } = await supabase.from("session_event_gm_details").insert({ event_id: data.id, payload: params.gmDetails });
  if (detailsError) throw new Error(detailsError.message);
  return mergeGmDetails({ ...data, session_event_gm_details: { payload: params.gmDetails } });
}

/** ADR 0130 — ferme une session : la suivante s'ouvrira d'elle-même (`getOrOpenSessionForCampaign`), avec un fil neuf. */
export async function endSession(supabase: TypedClient, sessionId: string): Promise<void> {
  const { error } = await supabase.from("sessions").update({ ended_at: new Date().toISOString() }).eq("id", sessionId);
  if (error) throw new Error(error.message);
}
