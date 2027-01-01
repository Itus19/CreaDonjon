/**
 * V3-F2 — annuler un tour du solo (PDD §29 « Annulation »). Fonctions pures
 * sur le journal (`session_events`), qui reste en ajout seul : une annulation
 * y écrit un événement `system` portant `undo_turn.event_ids`, jamais une
 * suppression. Un tour commence à une action de la joueuse (`player_action`
 * ou `roll` d'acteur `player`) et court jusqu'à la fin du journal non défait.
 */

export interface JournalEvent {
  id: string;
  seq: number;
  kind: string;
  actor: string;
  payload: Record<string, unknown>;
}

/** L'état relevé au début du tour (`undo_before` du premier événement) : le personnage, la scène et, depuis V3.2-8, l'inventaire. */
export interface TurnBefore {
  entity_id: string;
  runtime: unknown;
  scene: unknown;
  /** V3.2-8 : l'inventaire du personnage (`null` : il n'en avait pas). Absent d'un tour journalisé avant : rien à restaurer. */
  inventory?: unknown;
  /** V4-64 (ADR 0151) : en combat, le compte du tour de la ligne du personnage (`turn_usage`), tel qu'avant le premier geste. Absent : hors combat. */
  turn_usage?: { participant_id: string; combat_id: string; turn_usage: unknown; /** Le round où ce tour a commencé. Absent d'un tour d'avant : le round ne revient pas. */ round?: number };
  /** V5-41 : en combat, la place de chaque ligne sur le plan au début du tour (les pas ne se journalisent pas un à un). Absent d'un tour d'avant. */
  places?: Record<string, { x: number; y: number } | null>;
}

export interface UndoableTurn {
  startId: string;
  startSeq: number;
  /** Les événements du tour, dans l'ordre du journal. */
  eventIds: string[];
  /** `null` : un tour journalisé avant V3-F2, sans état relevé. */
  before: TurnBefore | null;
  /** ADR 0123 : les sacs d'autres fiches que le tour a remplis (un voleur), tels qu'avant le tour. Absent : aucun. */
  othersInventoryBefore?: { entity_id: string; inventory: unknown }[];
  /** V3.2-94 : les blocs `quest` que le tour a changés (offre acceptée, étape cochée), tels qu'avant le tour. Absent : aucun. */
  questsBefore?: { block_id: string; data: unknown }[];
  /** V3.2-112 : les blocs `intrigue` que le tour a changés (quête née d'un indice ou d'une demande d'aide, intrigue aidée ou déjouée), tels qu'avant le tour. Absent : aucun. */
  intriguesBefore?: { block_id: string; data: unknown }[];
  /** V3.2-112 : ce qu'une intrigue déjouée pendant le tour a écrit ailleurs (régime, frise, liens, attitudes), à défaire. Absent : rien. */
  intrigueEffects?: IntrigueSideEffect[];
  /** V3.2-119 : les lignes de combat que le tour a changées (dégâts, états), telles qu'avant le tour. Absent : aucune. */
  participantsBefore?: { combatId: string; participantId: string; before: Record<string, unknown> }[];
  /** V5-41 : les effets qui duraient et qu'un round repris a retirés : annuler le sort les remet. Absent : aucun. */
  effetsRetires?: Record<string, unknown>[];
}

/**
 * V3.2-112 — Un effet de bord d'une intrigue pendant un tour, relevé
 * (`intrigue_effect`) pour que « Annuler ce tour » le défasse : un bloc
 * changé (le régime de la ville) ou créé, une entrée ajoutée à la frise, un
 * lien ajouté, une attitude changée.
 */
export type IntrigueSideEffect =
  | { kind: "block_before"; block_id: string; data: unknown }
  | { kind: "block_created"; entity_id: string; block_type: string }
  | { kind: "timeline_entry_added"; entry_id: string }
  | { kind: "relation_added"; source: string; type: string; target: string }
  | { kind: "attitude_before"; campaign_id: string; source: string; target: string; axes: unknown }
  /** V3.2-145 : une fiche née pendant le tour (une intrigue, une page de notable). */
  | { kind: "entity_created"; entity_id: string };

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Les événements déjà défaits par une annulation précédente. */
export function undoneEventIds(events: readonly JournalEvent[]): Set<string> {
  const out = new Set<string>();
  for (const e of events) {
    const undo = e.payload.undo_turn;
    if (e.kind !== "system" || !estObjet(undo) || !Array.isArray(undo.event_ids)) continue;
    for (const id of undo.event_ids) if (typeof id === "string") out.add(id);
  }
  return out;
}

const estAnnulation = (e: JournalEvent): boolean => e.kind === "system" && estObjet(e.payload.undo_turn);
// V4-64 (ADR 0151) : un geste qui continue le tour du personnage en combat (`suite_du_tour`) n'en ouvre pas un.
const commenceUnTour = (e: JournalEvent): boolean => e.actor === "player" && (e.kind === "player_action" || e.kind === "roll") && e.payload.suite_du_tour !== true;

function avantDe(e: JournalEvent): TurnBefore | null {
  const b = e.payload.undo_before;
  if (!estObjet(b) || typeof b.entity_id !== "string") return null;
  const usage = b.turn_usage;
  const turnUsage = estObjet(usage) && typeof usage.participant_id === "string" && typeof usage.combat_id === "string" && "turn_usage" in usage
      ? { turn_usage: { participant_id: usage.participant_id, combat_id: usage.combat_id, turn_usage: usage.turn_usage, ...(typeof usage.round === "number" ? { round: usage.round } : {}) } }
      : {};
  const places = estObjet(b.places) ? { places: Object.fromEntries(Object.entries(b.places).flatMap(([id, p]) => (p === null || (estObjet(p) && typeof p.x === "number" && typeof p.y === "number") ? [[id, p as { x: number; y: number } | null]] : []))) } : {};
  return { entity_id: b.entity_id, runtime: b.runtime ?? null, scene: b.scene ?? null, ...("inventory" in b ? { inventory: b.inventory ?? null } : {}), ...turnUsage, ...places };
}

/** Le journal encore vivant, dans l'ordre, et le rang de l'action qui ouvre chaque tour. */
function toursVivants(events: readonly JournalEvent[]): { vivants: JournalEvent[]; debuts: number[] } {
  const defaits = undoneEventIds(events);
  const vivants = [...events].sort((a, b) => a.seq - b.seq).filter((e) => !defaits.has(e.id) && !estAnnulation(e));
  return { vivants, debuts: vivants.flatMap((e, i) => (commenceUnTour(e) ? [i] : [])) };
}

/** Le dernier tour encore annulable, ou `null`. Un second appel, après annulation, remonte d'un tour. */
export function lastUndoableTurn(events: readonly JournalEvent[]): UndoableTurn | null {
  const { vivants, debuts } = toursVivants(events);
  const debut = debuts.at(-1);
  return debut === undefined ? null : releverLeTour(vivants.slice(debut));
}

/**
 * V5-41 — le round que « Remonter le temps » reprend : du début du tour
 * précédent de qui lance jusqu'à maintenant. `enCours` : son tour est déjà
 * ouvert par un geste, le précédent est donc celui d'avant. `null` quand rien
 * ne se reprend : aucun tour d'avant, un tour sans relevé ou d'un autre combat,
 * un combat qui s'y ouvre, ou un round déjà repris (pas de chaîne vers le passé).
 */
export function tourDAvant(events: readonly JournalEvent[], p: { combatId: string; enCours: boolean }): UndoableTurn | null {
  const { vivants, debuts } = toursVivants(events);
  const debut = debuts.at(p.enCours ? -2 : -1);
  if (debut === undefined) return null;
  const tour = vivants.slice(debut);
  if (tour.some((e) => e.payload.rewind !== undefined || e.payload.combat_opened_id !== undefined)) return null;
  const r = releverLeTour(tour);
  return r.before?.turn_usage?.combat_id === p.combatId ? r : null;
}

function releverLeTour(tour: readonly JournalEvent[]): UndoableTurn {
  const premier = tour[0]!;
  const before = avantDe(premier);
  // V4-24 : la récompense d'une quête relève le sac du personnage ; un échange du même tour l'a relevé avant, et c'est celui-là qui compte.
  const autres = autresSacsAvant(tour).filter((a) => !(before && "inventory" in before && a.entity_id === before.entity_id));
  const quetes = relevesAvant(tour, "quest_before");
  const intrigues = relevesAvant(tour, "intrigue_before");
  const effets = effetsDIntrigue(tour);
  const lignes = lignesAvant(tour);
  const retires = tour.flatMap((e) => (Array.isArray(e.payload.effects_removed) ? e.payload.effects_removed.filter(estObjet) : []));
  return {
    startId: premier.id,
    startSeq: premier.seq,
    eventIds: tour.map((e) => e.id),
    before,
    ...(autres.length > 0 ? { othersInventoryBefore: autres } : {}),
    ...(quetes.length > 0 ? { questsBefore: quetes } : {}),
    ...(intrigues.length > 0 ? { intriguesBefore: intrigues } : {}),
    ...(effets.length > 0 ? { intrigueEffects: effets } : {}),
    ...(lignes.length > 0 ? { participantsBefore: lignes } : {}),
    ...(retires.length > 0 ? { effetsRetires: retires } : {}),
  };
}

/**
 * V3.2-119 — les événements `combat` du tour qui ont changé une ligne
 * (`patchCombatParticipant` garde `before`) ; pour une ligne changée deux fois
 * (touchée, puis immobilisée), le premier relevé. Une annulation de la table
 * (`is_undo`) n'est pas un changement du tour.
 */
function lignesAvant(tour: readonly JournalEvent[]): { combatId: string; participantId: string; before: Record<string, unknown> }[] {
  const vus = new Map<string, { combatId: string; participantId: string; before: Record<string, unknown> }>();
  for (const e of tour) {
    const p = e.payload;
    if (e.kind !== "combat" || p.target !== "participant" || p.is_undo === true) continue;
    if (typeof p.targetId !== "string" || typeof p.combatId !== "string" || !estObjet(p.before) || vus.has(p.targetId)) continue;
    vus.set(p.targetId, { combatId: p.combatId, participantId: p.targetId, before: p.before });
  }
  return [...vus.values()];
}

/**
 * V3.2-94 et V3.2-112 — les relevés d'un bloc (`quest_before`, `intrigue_before`)
 * du tour ; pour un bloc relevé deux fois (acceptée puis une étape cochée), le premier.
 */
function relevesAvant(tour: readonly JournalEvent[], cle: "quest_before" | "intrigue_before"): { block_id: string; data: unknown }[] {
  const vus = new Map<string, unknown>();
  for (const e of tour) {
    const r = e.payload[cle];
    if (!estObjet(r) || typeof r.block_id !== "string" || vus.has(r.block_id)) continue;
    vus.set(r.block_id, r.data ?? null);
  }
  return [...vus].map(([block_id, data]) => ({ block_id, data }));
}

/** Les relevés `others_inventory_before` du tour ; pour une fiche relevée deux fois, le premier (l'état d'avant le tour). */
function autresSacsAvant(tour: readonly JournalEvent[]): { entity_id: string; inventory: unknown }[] {
  const vus = new Map<string, unknown>();
  for (const e of tour) {
    const lot = e.payload.others_inventory_before;
    if (!Array.isArray(lot)) continue;
    for (const r of lot) {
      if (!estObjet(r) || typeof r.entity_id !== "string" || vus.has(r.entity_id)) continue;
      vus.set(r.entity_id, r.inventory ?? null);
    }
  }
  return [...vus].map(([entity_id, inventory]) => ({ entity_id, inventory }));
}

const chaine = (v: unknown): v is string => typeof v === "string" && v.length > 0;

/** Lit un relevé `intrigue_effect` ; `null` s'il est mal formé. */
function lireEffet(r: unknown): IntrigueSideEffect | null {
  if (!estObjet(r)) return null;
  if (r.kind === "block_before" && chaine(r.block_id)) return { kind: "block_before", block_id: r.block_id, data: r.data ?? null };
  if (r.kind === "block_created" && chaine(r.entity_id) && chaine(r.block_type)) return { kind: "block_created", entity_id: r.entity_id, block_type: r.block_type };
  if (r.kind === "entity_created" && chaine(r.entity_id)) return { kind: "entity_created", entity_id: r.entity_id };
  if (r.kind === "timeline_entry_added" && chaine(r.entry_id)) return { kind: "timeline_entry_added", entry_id: r.entry_id };
  if (r.kind === "relation_added" && chaine(r.source) && chaine(r.type) && chaine(r.target)) return { kind: "relation_added", source: r.source, type: r.type, target: r.target };
  if (r.kind === "attitude_before" && chaine(r.campaign_id) && chaine(r.source) && chaine(r.target)) return { kind: "attitude_before", campaign_id: r.campaign_id, source: r.source, target: r.target, axes: r.axes ?? null };
  return null;
}

/**
 * V3.2-112 — les effets de bord des intrigues relevés pendant le tour, dans
 * l'ordre. Un bloc ou une attitude relevés deux fois : le premier relevé
 * (l'état d'avant le tour).
 */
function effetsDIntrigue(tour: readonly JournalEvent[]): IntrigueSideEffect[] {
  const out: IntrigueSideEffect[] = [];
  const vus = new Set<string>();
  for (const e of tour) {
    const effet = lireEffet(e.payload.intrigue_effect);
    if (!effet) continue;
    const cle = effet.kind === "block_before" ? `b:${effet.block_id}` : effet.kind === "attitude_before" ? `a:${effet.campaign_id}:${effet.source}:${effet.target}` : null;
    if (cle) {
      if (vus.has(cle)) continue;
      vus.add(cle);
    }
    out.push(effet);
  }
  return out;
}
