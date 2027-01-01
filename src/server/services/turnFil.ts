import "server-only";
import { zVueDuTableau } from "@/src/i18n/guildeFr";
import { texteDuCombat } from "@/src/core/plume/combatAuJournal";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { FilItem } from "@/lib/solo/types";
import type { TraceStep } from "@/src/core/formula/evaluate";
import { debutDesDerniersTours, debutDeTourJusqua, listJournalDesQuetes, listSessionEvents, listSessionEventsDepuis, type SessionEventRow } from "@/src/server/repos/sessions";
import { versJournal } from "@/src/server/services/finDuJournal";
import { undoneEventIds } from "@/src/core/rules/turnUndo";
import { heureDuTour, summarizeTurns, timeChipText } from "@/src/core/rules/turnSummary";
import { etatDesOffres, type EtatOffre } from "@/src/core/rules/soloQuests";
import { recompensesNegociees } from "@/src/core/rules/questReward";
import type { GameTime } from "@/src/core/rules/scene";
import { lireLaSceneDite } from "@/src/core/rules/texteDeScene";
import { lireOuverture, texteDOuverture } from "@/src/core/rules/ouverture";

type TypedClient = SupabaseClient<Database>;

/**
 * V3-D4 — Le fil, tel que `session_events` le rend.
 *
 * « Le fil EST `session_events` rendu. Recharger la page le reconstruit à
 * l'identique » — c'est ce qui referme la limite connue de V3-B1/B2, où le
 * fil de l'écran solo était un état de composant (`IntentBar`'s `turns`),
 * perdu au moindre rechargement alors que les faits, eux, étaient déjà en
 * base. Ce module ne construit rien de nouveau : il relit ce que B1, B2,
 * B4 et B5 ont déjà écrit, chacun dans SA forme de payload — c'est le seul
 * endroit qui doit connaître ces formes, verrouillé par
 * `turnFil.test.ts`.
 *
 * `kind: "roll"` couvre trois sous-formes distinctes selon la clé
 * présente dans le payload (`check`, `attack`, `damage`) — jamais deux à
 * la fois depuis V3-B5 (une attaque et ses dégâts sont deux événements
 * `roll` séparés, chaînés, pas un seul événement combiné).
 */

function mapNarration(base: { id: string; seq: number; createdAt: string }, payload: Record<string, unknown>): FilItem {
  const npc = payload.npc_reaction as { npc_id: string; text: string; npc_name?: unknown; npc_attitude?: unknown } | null | undefined;
  return {
    ...base,
    kind: "narration",
    text: String(payload.text ?? ""),
    npcReaction: npc
      ? {
          npcId: npc.npc_id,
          text: npc.text,
          // Absents des répliques écrites avant qu'on les garde : `null`, jamais un nom deviné.
          npcName: typeof npc.npc_name === "string" && npc.npc_name !== "" ? npc.npc_name : null,
          attitude: typeof npc.npc_attitude === "string" && npc.npc_attitude !== "" ? npc.npc_attitude : null,
        }
      : null,
    ...(payload.coupe === "delai" || payload.coupe === "echec"
      ? { coupe: { raison: payload.coupe, tourId: typeof payload.from_event === "string" ? payload.from_event : null } }
      : {}),
  };
}

/** V4-226 — la scène que le moteur a dite de chaque tour, tant qu'aucun récit ne l'a raconté : le récit la remplace. */
function scenesDites(events: readonly SessionEventRow[], racontes: ReadonlySet<unknown>, recrits: ReadonlySet<string> = new Set()): Map<string, { scene: string; causes?: string[] }> {
  const out = new Map<string, { scene: string; causes?: string[] }>();
  for (const e of events) {
    const payload = e.kind === "rule_application" ? (e.payload as { du_tour?: unknown; combat_de?: unknown; avant_le_combat?: unknown; scene?: unknown } | null) : null;
    // V4-313 : le combat raconté d'un geste, puis la scène du même tour quand le combat vient de finir.
    const geste = payload?.du_tour ?? payload?.combat_de;
    if (typeof geste !== "string" || racontes.has(geste) || recrits.has(e.id)) continue;
    const dite = payload?.combat_de ? null : lireLaSceneDite(payload?.scene);
    const texte = payload?.combat_de ? texteDuCombat(payload) : dite?.texte;
    const deja = out.get(geste);
    // V4-315 : la route coupée par une embuscade se lit avant les coups.
    const suite = payload?.avant_le_combat ? [texte, deja?.scene] : [deja?.scene, texte];
    const causes = [...new Set([...(deja?.causes ?? []), ...(dite?.causes ?? [])])];
    if (texte) out.set(geste, { scene: suite.filter(Boolean).join(" "), ...(causes.length > 0 ? { causes } : {}) });
  }
  return out;
}

/** V4-317 — ce qu'un texte reformulé remplace : ces passages-là, et pas ce que le moteur a raconté du même geste ensuite. */
const recritPar = (e: SessionEventRow): string[] => {
  const ids = e.kind === "narration" ? (e.payload as { reformule?: unknown } | null)?.reformule : undefined;
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
};

/** V4-317 — le texte que le moteur a écrit d'un geste, tel que le fil le montre, et les événements d'où il vient. */
export function texteDuGeste(events: readonly SessionEventRow[], eventId: string): { texte: string; sources: string[] } | null {
  const texte = scenesDites(events, new Set()).get(eventId)?.scene;
  return texte ? { texte, sources: events.map((e) => e.id) } : null;
}

/** V4-18 — les récits coupés que « Raconter ce tour » a remplacés : seul le dernier d'un même tour se montre. */
function recitsRemplaces(events: readonly SessionEventRow[]): Set<string> {
  const lus = events.filter((e) => e.kind === "narration").map((e) => ({ id: e.id, seq: e.seq, payload: (e.payload as { from_event?: unknown; coupe?: unknown } | null) ?? {} }));
  return new Set(lus.filter((a) => a.payload.coupe && lus.some((b) => b.seq > a.seq && b.payload.from_event === a.payload.from_event)).map((a) => a.id));
}

/**
 * V4-18 — l'événement que « Raconter ce tour » redemande : le dernier geste
 * (action libre ou jet) du dernier tour, si aucun récit n'y a encore été écrit.
 */
function tourMuet(events: readonly SessionEventRow[], debut: string | undefined): string | null {
  const premier = events.find((e) => e.id === debut);
  if (!premier) return null;
  const tour = events.filter((e) => e.seq >= premier.seq);
  if (tour.some((e) => e.kind === "narration")) return null;
  return tour.filter((e) => (e.kind === "player_action" || e.kind === "roll") && e.actor === premier.actor).sort((a, b) => b.seq - a.seq)[0]?.id ?? null;
}

function mapPlayerAction(base: { id: string; seq: number; createdAt: string }, payload: Record<string, unknown>): FilItem {
  const intent = payload.intent as { text?: string } | undefined;
  return { ...base, kind: "player_action", text: intent?.text ?? "", facts: (payload.facts as string[] | undefined) ?? [] };
}

function mapRoll(base: { id: string; seq: number; createdAt: string }, payload: Record<string, unknown>): FilItem {
  // V3.2-68 : l'ordre d'initiative a sa carte, juste dessous ; le jet ne le répète pas.
  const facts = ((payload.facts as string[] | undefined) ?? []).filter((f) => !(payload.initiative_order && f.startsWith("Ordre d'initiative :")));
  const origin = (payload.origin as string | undefined) ?? null;
  const check = payload.check as { total: number; verdict: "success" | "fail" | null; trace: TraceStep[] } | undefined;
  const attack = payload.attack as { total: number; trace: TraceStep[] } | null | undefined;
  const damage = payload.damage as { total: number; trace: TraceStep[] } | null | undefined;
  const attackVerdict = payload.verdict as "hit" | "miss" | null | undefined;
  // V3.2-20 : la phrase du joueur, montrée en bulle au-dessus du jet. Pas pour
  // les dégâts chaînés : ils portent la même phrase que l'attaque qui les précède.
  // V3.2-68 : ni pour l'attaque qui suit un jet d'initiative, déjà sous la même phrase.
  const intent = payload.intent as { text?: unknown; kind?: unknown; after_initiative?: unknown } | undefined;
  const actionText = typeof intent?.text === "string" && intent.text !== "" && intent.kind !== "weapon_damage" && intent.after_initiative !== true ? intent.text : null;

  if (check) {
    return { ...base, kind: "roll", facts, total: check.total, verdict: check.verdict, trace: check.trace, origin, actionText };
  }
  if (attack) {
    const verdict = attackVerdict === "hit" ? "success" : attackVerdict === "miss" ? "fail" : null;
    return { ...base, kind: "roll", facts, total: attack.total, verdict, trace: attack.trace, origin, actionText };
  }
  if (damage) {
    return { ...base, kind: "roll", facts, total: damage.total, verdict: null, trace: damage.trace, origin, actionText };
  }
  // Ne devrait jamais arriver (un `roll` porte toujours l'une des trois cles
  // depuis `finishResolution`, turnIntent.ts) : un repli honnete plutot
  // qu'un ecran qui casse si un jour un appelant en ecrit un autrement.
  return { ...base, kind: "roll", facts, total: null, verdict: null, trace: [], origin, actionText };
}

function mapRuleApplication(base: { id: string; seq: number; createdAt: string }, payload: Record<string, unknown>): FilItem {
  // `changes_text`/`hints_text`/`ignored_text` sont deja les phrases telles
  // qu'affichees a l'ecran au moment du tour — jamais recalculees depuis
  // `changes` (TurnChange bruts), qui demanderait de rejouer `nameOf`.
  return {
    ...base,
    kind: "rule_application",
    changes: (payload.changes_text as string[] | undefined) ?? [],
    hints: (payload.hints_text as string[] | undefined) ?? [],
    ignored: (payload.ignored_text as string[] | undefined) ?? [],
  };
}

/**
 * V3.2-213 — l'ouverture, rendue comme une mise en contexte plutôt que comme
 * « 2 changements » : le texte du moteur, et les faits qui ne la répètent pas
 * (lieu, heure et accroche y sont déjà). `null` : ce n'est pas une ouverture.
 */
export function mapOpening(base: { id: string; seq: number; createdAt: string }, payload: Record<string, unknown>, narrated: boolean): FilItem | null {
  const ouverture = lireOuverture(payload);
  if (!ouverture) return null;
  const faits = ((payload.changes_text as unknown[] | undefined) ?? []).filter((f): f is string => typeof f === "string");
  const others = faits.filter((f) => !f.startsWith("Ouverture de la partie à ") && !f.startsWith("Accroche ("));
  return { ...base, kind: "opening", text: texteDOuverture(ouverture), narrated, others };
}

function mapWorldUpdate(base: { id: string; seq: number; createdAt: string }, payload: Record<string, unknown>): FilItem {
  return { ...base, kind: "world_update", note: String(payload.note ?? "") };
}

/** V3.2-94 — la carte d'une offre de quête ; `null` si le payload n'en porte pas (un `world_update` ordinaire). */
function mapQuestOffer(base: { id: string; seq: number; createdAt: string }, payload: Record<string, unknown>, etat: EtatOffre | undefined, negociees: ReadonlyMap<string, string | null>): FilItem | null {
  const o = payload.quest_offer as { block_id?: unknown; title?: unknown; giver_name?: unknown; objectives?: unknown; reward_text?: unknown } | undefined;
  if (!o || typeof o.block_id !== "string" || !etat) return null;
  return {
    ...base,
    kind: "quest_offer",
    blockId: o.block_id,
    title: typeof o.title === "string" ? o.title : "",
    giverName: typeof o.giver_name === "string" && o.giver_name !== "" ? o.giver_name : null,
    objectives: Array.isArray(o.objectives) ? o.objectives.filter((x): x is string => typeof x === "string") : [],
    // V3.2-116 : après une négociation, la somme convenue ; jamais le budget du donneur (`budget_po`), secret du MJ.
    rewardText: negociees.has(o.block_id) ? (negociees.get(o.block_id) ?? null) : typeof o.reward_text === "string" && o.reward_text !== "" ? o.reward_text : null,
    etat,
  };
}

/** V4-355 — la carte du tableau de la guilde ; `null` si le payload n'en porte pas. Relu tel que le moteur l'a écrit, déjà en mots. */
export function mapGuildBoard(base: { id: string; seq: number; createdAt: string }, payload: Record<string, unknown>): FilItem | null {
  const lu = zVueDuTableau.safeParse(payload.guild_board);
  return lu.success ? { ...base, kind: "guild_board", ...lu.data } : null;
}

/** V3.2-68 — la carte « Ordre d'initiative » d'un jet d'initiative ; `null` si le payload n'en porte pas. */
export function mapInitiativeOrder(base: { id: string; seq: number; createdAt: string }, payload: Record<string, unknown>): FilItem | null {
  const o = payload.initiative_order as { round?: unknown; rangs?: unknown } | undefined;
  if (!o || !Array.isArray(o.rangs)) return null;
  const rangs = o.rangs.flatMap((r: unknown) => {
    if (typeof r !== "object" || r === null) return [];
    const x = r as { label?: unknown; initiative?: unknown; soi?: unknown; camp?: unknown };
    if (typeof x.label !== "string") return [];
    return [{ label: x.label, initiative: typeof x.initiative === "number" ? x.initiative : null, soi: x.soi === true, camp: x.camp === "allie" ? ("allie" as const) : ("adverse" as const) }];
  });
  return { ...base, id: `initiative-${base.id}`, kind: "initiative_order", round: typeof o.round === "number" ? o.round : 1, rangs };
}

/**
 * V4-65 — la carte d'une attaque d'opportunité offerte par un tour des PNJ, et
 * son état : la réponse est le tour des PNJ suivant qui la reprend
 * (`reprise_opportunite`). `null` si le payload n'en offre pas.
 */
export function mapOpportunite(
  base: { id: string; seq: number; createdAt: string },
  payload: Record<string, unknown>,
  suivants: readonly { seq: number; payload: Record<string, unknown> }[]
): FilItem | null {
  const o = payload.opportunite as { pnj_participant_id?: unknown; pnj_label?: unknown } | undefined;
  if (!o || typeof o.pnj_participant_id !== "string") return null;
  const reponse = suivants.find((e) => e.seq > base.seq && (e.payload.reprise_opportunite as { pnj_participant_id?: unknown } | undefined)?.pnj_participant_id === o.pnj_participant_id);
  const frappe = (reponse?.payload.reprise_opportunite as { frappe?: unknown } | undefined)?.frappe === true;
  return {
    ...base,
    id: `opportunite-${base.id}`,
    kind: "opportunity_offer",
    pnjParticipantId: o.pnj_participant_id,
    pnjLabel: typeof o.pnj_label === "string" ? o.pnj_label : "",
    etat: !reponse ? "en_attente" : frappe ? "frappe" : "laisse",
  };
}

/**
 * V4-109 (esquisse A) — la ligne d'une réaction offerte par un tour des PNJ
 * (Contresort, Représailles), et son état : la réponse est le tour des PNJ
 * suivant qui la reprend (`reprise_reaction`). `null` si le payload n'en offre pas.
 */
export function mapReactionPj(
  base: { id: string; seq: number; createdAt: string },
  payload: Record<string, unknown>,
  suivants: readonly { seq: number; payload: Record<string, unknown> }[]
): FilItem | null {
  const o = payload.reaction_pj as { pnj_participant_id?: unknown; pnj_label?: unknown; kind?: unknown; label?: unknown; sort?: unknown; cible?: unknown } | undefined;
  if (!o || typeof o.pnj_participant_id !== "string" || (o.kind !== "contresort" && o.kind !== "represailles" && o.kind !== "rattrapage" && o.kind !== "branches")) return null;
  const reponse = suivants.find((e) => e.seq > base.seq && (e.payload.reprise_reaction as { pnj_participant_id?: unknown } | undefined)?.pnj_participant_id === o.pnj_participant_id);
  const reagi = (reponse?.payload.reprise_reaction as { reagi?: unknown } | undefined)?.reagi === true;
  return {
    ...base,
    id: `reaction-${base.id}`,
    kind: "event_reaction_offer",
    pnjParticipantId: o.pnj_participant_id,
    pnjLabel: typeof o.pnj_label === "string" ? o.pnj_label : "",
    reaction: o.kind,
    label: typeof o.label === "string" ? o.label : "",
    sort: typeof o.sort === "string" ? o.sort : null,
    ...(typeof o.cible === "string" ? { cible: o.cible } : {}),
    etat: !reponse ? "en_attente" : reagi ? "reagi" : "laisse",
  };
}

/**
 * V4-67 (esquisse B) — la carte de l'action prête déclenchée pendant un tour
 * des PNJ, ses cibles et son état : la réponse est le tour des PNJ suivant
 * qui la reprend (`reprise_pret`). `null` si le payload n'en offre pas.
 */
export function mapPret(
  base: { id: string; seq: number; createdAt: string },
  payload: Record<string, unknown>,
  suivants: readonly { seq: number; payload: Record<string, unknown> }[]
): FilItem | null {
  const o = payload.pret as { pnj_participant_id?: unknown; pnj_label?: unknown; action?: unknown; sort?: unknown; cibles?: unknown } | undefined;
  if (!o || typeof o.pnj_participant_id !== "string") return null;
  const reponse = suivants.find((e) => e.seq > base.seq && (e.payload.reprise_pret as { pnj_participant_id?: unknown } | undefined)?.pnj_participant_id === o.pnj_participant_id);
  const r = reponse?.payload.reprise_pret as { cible_label?: unknown; recul?: unknown } | undefined;
  const cibleLabel = typeof r?.cible_label === "string" ? r.cible_label : null;
  const cibles = Array.isArray(o.cibles)
    ? o.cibles.flatMap((c: unknown) => {
        const x = c as { id?: unknown; label?: unknown } | null;
        return x && typeof x.id === "string" && typeof x.label === "string" ? [{ id: x.id, label: x.label }] : [];
      })
    : [];
  return {
    ...base,
    id: `pret-${base.id}`,
    kind: "ready_offer",
    pnjParticipantId: o.pnj_participant_id,
    pnjLabel: typeof o.pnj_label === "string" ? o.pnj_label : "",
    action: o.action === "sort" || o.action === "recul" ? o.action : "attaque",
    sort: typeof o.sort === "string" ? o.sort : null,
    cibles,
    etat: !reponse ? "en_attente" : cibleLabel !== null || r?.recul === true ? "joue" : "garde",
    cibleLabel,
  };
}

/** V3-D4 — la reponse du MJ a une question posee hors du temps de jeu (`askSoloGm`, `src/server/ai/soloGmQuestion.ts`). */
function mapNote(base: { id: string; seq: number; createdAt: string }, payload: Record<string, unknown>): FilItem {
  return { ...base, kind: "note", question: String(payload.question ?? ""), answer: String(payload.answer ?? "") };
}

export function mapSessionEventToFilItem(row: SessionEventRow): FilItem {
  const base = { id: row.id, seq: row.seq, createdAt: row.created_at };
  const payload = (row.payload as Record<string, unknown> | null) ?? {};
  switch (row.kind) {
    case "narration":
      return mapNarration(base, payload);
    case "player_action":
      return mapPlayerAction(base, payload);
    case "roll":
      return mapRoll(base, payload);
    case "rule_application":
      return mapRuleApplication(base, payload);
    case "world_update":
      return mapWorldUpdate(base, payload);
    case "note":
      return mapNote(base, payload);
    default:
      // `system` : dans l'enum de SCHEMA.md §12, jamais ecrit aujourd'hui.
      // Un repli plutot qu'une exception — le fil reste lisible meme pour
      // un genre que ce module ne connait pas encore.
      return { ...base, kind: "other", label: row.kind };
  }
}

export async function buildFilForSession(supabase: TypedClient, sessionId: string, maintenant: GameTime | null = null, replier = true, notesDeCombat = false): Promise<FilItem[]> {
  const events = await listSessionEvents(supabase, sessionId);
  return withTurnSummaries(visibleInFil(events), maintenant, replier, notesDeCombat);
}

/** V4-374 — Les tours montrés à l'ouverture de l'écran, et ajoutés à chaque « Plus ancien ». */
export const TOURS_DU_FIL = 40;

/** Comment lire le fil : ce que la route passe à chacune de ses lectures. */
export interface LectureDuFil {
  maintenant: GameTime | null;
  replier: boolean;
  notesDeCombat: boolean;
}

/**
 * V4-374 — Le fil à l'ouverture : les derniers tours, pas toute la partie. `depuis` est le début du plus ancien tour
 * rendu, ou 0 quand il n'y a rien avant. `depuis` donné : tout ce que l'écran montre déjà, relu d'un coup (un tour
 * annulé, une offre répondue changent un élément ancien). `ecritDepuis` : le journal d'un combat, de son début.
 */
export async function buildFilOuverture(supabase: TypedClient, sessionId: string, p: LectureDuFil & { depuis?: number; ecritDepuis?: string }): Promise<{ items: FilItem[]; depuis: number }> {
  const debut = p.ecritDepuis !== undefined ? 0 : (p.depuis ?? (await debutDesDerniersTours(supabase, sessionId, TOURS_DU_FIL)) ?? 0);
  const events = await listSessionEventsDepuis(supabase, sessionId, debut, p.ecritDepuis === undefined ? {} : { ecritDepuis: p.ecritDepuis });
  return { items: withTurnSummaries(visibleInFil(events), p.maintenant, p.replier, p.notesDeCombat), depuis: debut };
}

/**
 * V4-374 — Les tours d'avant `avant` (le début du plus ancien tour connu de l'écran). Ce qui s'est passé depuis peut
 * encore y toucher : une annulation, la réponse à une offre. On le relit donc, champs utiles seulement.
 */
export async function buildFilAvant(supabase: TypedClient, sessionId: string, avant: number, p: Omit<LectureDuFil, "maintenant">): Promise<{ items: FilItem[]; depuis: number }> {
  const debut = (await debutDesDerniersTours(supabase, sessionId, TOURS_DU_FIL, avant)) ?? 0;
  const [lus, ensuite] = await Promise.all([listSessionEventsDepuis(supabase, sessionId, debut, { jusqua: avant }), listJournalDesQuetes(supabase, sessionId, avant)]);
  // Le premier tour déjà connu ne sert qu'à fermer le dernier de cette page : son heure de début est celle de sa fin.
  const suivant = lus.find((e) => e.seq === avant);
  const events = lus.filter((e) => e.seq < avant);
  const vivants = new Set(visibleInFil([...events, ...ensuite]).map((e) => e.id));
  return {
    items: withTurnSummaries(events.filter((e) => vivants.has(e.id)), suivant ? heureDuTour(versJournal(suivant)) : null, p.replier, p.notesDeCombat, ensuite.filter((e) => vivants.has(e.id))).map((i) =>
      i.kind === "turn_summary" ? { ...i, last: false, aRaconter: null } : i
    ),
    depuis: debut,
  };
}

/**
 * V4-166 — la ligne d'une modification de combat pour le journal du MJ, ou `null` quand elle n'apporte rien :
 * sans note, ou la note des effets d'un jet ciblé (« Cibler — … »), que le jet et son application disent déjà.
 * Une note sur un participant qui ne le nomme pas (« PV −5 ») prend son nom devant.
 */
export function noteDeCombat(payload: Record<string, unknown>): { note: string; byHand: boolean } | null {
  const note = typeof payload.note === "string" ? payload.note.trim() : "";
  if (note === "" || note.startsWith("Cibler — ")) return null;
  const apres = payload.after as { label?: unknown } | null | undefined;
  const nom = payload.target === "participant" && typeof apres?.label === "string" ? apres.label : null;
  return { note: nom && !note.includes(nom) ? `${nom} : ${note}` : note, byHand: payload.by_hand === true };
}

/**
 * V3.2-244 — La fin du fil, après le dernier élément que l'écran connaît (`apres`,
 * un `seq`). On repart du début du tour qui contient `apres`, pas de `apres` :
 * la ligne du tour en cours (changements, heure, « dernier tour ») et les
 * éléments repliés dans un tour se recalculent avec tout leur tour. Rend les
 * éléments de `seq >= depuis` ; l'écran remplace les siens de `seq >= depuis`
 * par ceux-là. `depuis = 0` : tout le fil (aucun tour avant `apres`).
 *
 * Ne couvre pas : un élément plus ancien que ce tour dont l'état change (une
 * carte d'offre de quête répondue, l'ouverture racontée après coup, un tour
 * annulé). Ces gestes-là relisent tout ce que l'écran montre (`buildFilOuverture`, V4-374).
 */
export async function buildFilApres(
  supabase: TypedClient,
  sessionId: string,
  apres: number,
  maintenant: GameTime | null = null,
  replier = true,
  notesDeCombat = false
): Promise<{ items: FilItem[]; depuis: number }> {
  const debut = await debutDeTourJusqua(supabase, sessionId, apres);
  if (debut === null) return { items: await buildFilForSession(supabase, sessionId, maintenant, replier, notesDeCombat), depuis: 0 };
  const events = await listSessionEventsDepuis(supabase, sessionId, debut);
  return { items: withTurnSummaries(visibleInFil(events), maintenant, replier, notesDeCombat), depuis: debut };
}

/**
 * V3.2-27 (ADR 0114) — le fil avec la ligne de chaque tour. Dans un tour, les
 * changements du moteur et du monde passent dans cette ligne au lieu de
 * s'afficher chacun à part ; hors tour (une scène posée avant toute action),
 * ils restent comme avant. `maintenant` : l'heure actuelle de la scène, qui
 * ferme le dernier tour.
 *
 * V4-166 : `replier = false` pour le journal de l'écran de bataille. À la table, un « tour » du solo court
 * d'une action de joueuse à la suivante et peut couvrir plusieurs combats : sa ligne mêlait alors à un jet
 * du combat en cours des effets d'un combat fini, datés de son dernier événement. Déplié, chaque effet
 * garde sa propre heure, et le journal ne prend que ceux du combat.
 * V4-166 : `notesDeCombat`, le journal du MJ seulement (la route le vérifie) : les notes des modifications de
 * combat (`noteDeCombat`). Jamais pour une joueuse : ces lignes portent les PV et les gestes des adversaires.
 */
export function withTurnSummaries(events: readonly SessionEventRow[], maintenant: GameTime | null, replier = true, notesDeCombat = false, ensuite: readonly SessionEventRow[] = []): FilItem[] {
  const journal = events.map(versJournal);
  const resumes = replier ? summarizeTurns(journal, maintenant) : [];
  // V3.2-94 : l'état de chaque carte d'offre, lu une fois pour tout le fil.
  // V4-374 : `ensuite`, ce que des tours plus récents, non rendus ici, ont répondu à ces offres.
  const quetes = [...journal, ...ensuite.map(versJournal)];
  const offres = etatDesOffres(quetes);
  const negociees = recompensesNegociees(quetes);
  const parFin = new Map(resumes.map((r) => [r.afterEventId, r]));
  // Le début du premier tour : avant lui, rien n'est replié.
  const premierTour = events.find((e) => e.id === resumes[0]?.startEventId)?.seq ?? Infinity;
  // V3.2-213 : les événements déjà racontés, pour savoir si l'ouverture l'est.
  const recrits = new Set(events.flatMap(recritPar));
  const racontes = new Set(events.filter((e) => e.kind === "narration" && recritPar(e).length === 0).map((e) => (e.payload as { from_event?: unknown } | null)?.from_event));
  // V4-65 : les reprises du tour des PNJ, où se lisent les réponses aux attaques d'opportunité.
  const reprises = events.flatMap((e) => {
    const payload = (e.payload as Record<string, unknown> | null) ?? {};
    return e.kind === "rule_application" && (payload.reprise_opportunite || payload.reprise_pret || payload.reprise_reaction) ? [{ seq: e.seq, payload }] : [];
  });
  const remplaces = recitsRemplaces(events);
  const scenes = scenesDites(events, racontes, recrits);
  const items: FilItem[] = [];
  // V4-24 : le moteur pose l'offre avant le récit, qui la raconte ; la carte se lit après lui, quand il y en a un.
  const cartes: FilItem[] = [];
  const poserLesCartes = () => items.push(...cartes.splice(0));
  for (const e of [...events].sort((a, b) => a.seq - b.seq)) {
    if (remplaces.has(e.id)) continue;
    const base = { id: e.id, seq: e.seq, createdAt: e.created_at };
    const offre = e.kind === "world_update" ? mapQuestOffer(base, (e.payload as Record<string, unknown> | null) ?? {}, offres.get(e.id), negociees) : null;
    const replie = e.seq >= premierTour && (e.kind === "rule_application" || e.kind === "world_update");
    // Une carte d'offre reste dans le fil, même dans un tour : on y répond.
    const ouverture = e.kind === "rule_application" ? mapOpening(base, (e.payload as Record<string, unknown> | null) ?? {}, racontes.has(e.id)) : null;
    if (e.kind === "roll" || e.kind === "player_action") poserLesCartes();
    const tableau = e.kind === "world_update" ? mapGuildBoard(base, (e.payload as Record<string, unknown> | null) ?? {}) : null;
    if (offre ?? tableau) cartes.push((offre ?? tableau)!);
    // L'ouverture précède toute action : jamais repliée dans un tour.
    else if (ouverture) items.push(ouverture);
    else if (notesDeCombat && e.kind === "combat") {
      const n = noteDeCombat((e.payload as Record<string, unknown> | null) ?? {});
      if (n) items.push({ ...base, kind: "combat_note", note: n.note, byHand: n.byHand });
    } else if (!replie) {
      const item = mapSessionEventToFilItem(e);
      const scene = scenes.get(e.id);
      items.push(scene && (item.kind === "player_action" || item.kind === "roll") ? { ...item, ...scene } : item);
    }
    // V4-65 : sous le tour des PNJ, l'attaque d'opportunité offerte ; elle reste visible, même dans un tour : on y répond.
    const opportunite = e.kind === "rule_application" ? mapOpportunite(base, (e.payload as Record<string, unknown> | null) ?? {}, reprises) : null;
    if (opportunite) items.push(opportunite);
    // V4-109 (esquisse A) : la réaction offerte (Contresort, Représailles) ; visible même dans un tour, on y répond.
    const reaction = e.kind === "rule_application" ? mapReactionPj(base, (e.payload as Record<string, unknown> | null) ?? {}, reprises) : null;
    if (reaction) items.push(reaction);
    // V4-67 (esquisse B) : l'action prête déclenchée, avec ses cibles ; visible même dans un tour, on y répond.
    const pret = e.kind === "rule_application" ? mapPret(base, (e.payload as Record<string, unknown> | null) ?? {}, reprises) : null;
    if (pret) items.push(pret);
    // V3.2-68 : sous le jet d'initiative, la carte de l'ordre.
    const ordre = e.kind === "roll" ? mapInitiativeOrder(base, (e.payload as Record<string, unknown> | null) ?? {}) : null;
    if (ordre) items.push(ordre);
    const r = parFin.get(e.id);
    if (r || e.kind === "narration") poserLesCartes();
    if (r) {
      items.push({
        id: `tour-${r.startEventId}`,
        seq: r.afterSeq,
        createdAt: e.created_at,
        kind: "turn_summary",
        time: r.time ? timeChipText(r.time) : null,
        changes: r.changes,
        hints: r.hints,
        ignored: r.ignored,
        worldNotes: r.worldNotes,
        last: r.last,
        aRaconter: r.last ? tourMuet(events, r.startEventId) : null,
      });
    }
  }
  poserLesCartes();
  return items;
}

/**
 * V3-F2 — le fil ne montre ni les événements d'un tour annulé, ni l'annulation
 * elle-même : le journal les garde (ajout seul), l'écran raconte la partie
 * telle qu'elle continue.
 */
export function visibleInFil(events: readonly SessionEventRow[]): SessionEventRow[] {
  const defaits = undoneEventIds(events.map((e) => ({ id: e.id, seq: e.seq, kind: e.kind, actor: e.actor, payload: (e.payload as Record<string, unknown> | null) ?? {} })));
  // ADR 0124 : l'épilogue vit sur l'écran de fin, pas dans le fil.
  return events.filter((e) => !defaits.has(e.id) && !(e.kind === "system" && ((e.payload as { undo_turn?: unknown } | null)?.undo_turn !== undefined || (e.payload as { epilogue?: unknown } | null)?.epilogue !== undefined)));
}
