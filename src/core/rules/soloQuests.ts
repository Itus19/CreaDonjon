import type { QuestBlockData, QuestReward } from "../schemas/blocks/quest";
import { normalizeForMatching } from "../linker/normalize";
import { XP_LEVEL_THRESHOLDS } from "./experience";
import { undoneEventIds, type JournalEvent } from "./turnUndo";

/**
 * V3.2-94 (ADR 0128) — Les quêtes du solo : proposées par la narration,
 * acceptées ou refusées par la personne qui joue. Fonctions pures : le
 * service (`src/server/services/soloQuests.ts`) lit et écrit, ce module
 * tranche. L'IA propose (un donneur présent, un titre, des étapes, un enjeu
 * dans une liste fermée) ; le moteur valide contre la scène et le wiki, et
 * chiffre la récompense (règle 8).
 *
 * Le journal porte deux formes, dans des événements `world_update` :
 * - `quest_offer` : la carte de l'offre dans le fil ;
 * - `quest_change` : un changement d'état (réponse à l'offre, puis V3.2-95).
 * Ce module est le seul à les relire.
 */

export const QUEST_STAKES = ["modeste", "serieux", "grand"] as const;
export type QuestStakes = (typeof QUEST_STAKES)[number];

/** Une étape de plus qu'une quête du livre n'en compte d'ordinaire : au-delà, c'est une campagne, pas une quête. */
const MAX_ETAPES = 5;

export interface NouvelleQueteProposee {
  giverId: string;
  title: string;
  objectives: string[];
  stakes: QuestStakes;
}

export type RefusDeQuete = "donneur_absent" | "sans_titre" | "sans_etape" | "deja_connue" | "deja_commencee" | "deja_proposee";

const cle = (texte: string) => normalizeForMatching(texte.trim()).replace(/\s+/g, " ");

/**
 * Le moteur valide une quête inventée par la narration : son donneur est
 * présent dans la scène (l'enum de l'outil le borne déjà ; ceci est la
 * seconde barrière, contre une scène qui a bougé entre-temps), elle a un
 * titre et au moins une étape, et le wiki n'a pas déjà une quête de ce nom
 * (un modèle qui repropose la même à chaque tour en créerait dix).
 */
export function validerNouvelleQuete(
  p: NouvelleQueteProposee,
  ctx: { presentIds: readonly string[]; titresConnus: readonly string[] }
): { ok: true; title: string; objectives: string[] } | { ok: false; raison: RefusDeQuete } {
  if (!ctx.presentIds.includes(p.giverId)) return { ok: false, raison: "donneur_absent" };
  const title = p.title.trim();
  if (title === "") return { ok: false, raison: "sans_titre" };
  const objectives = p.objectives.map((o) => o.trim()).filter((o) => o !== "").slice(0, MAX_ETAPES);
  if (objectives.length === 0) return { ok: false, raison: "sans_etape" };
  if (ctx.titresConnus.some((t) => cle(t) === cle(title))) return { ok: false, raison: "deja_connue" };
  return { ok: true, title, objectives };
}

/** Une quête écrite dans le wiki se propose quand son donneur la confie : elle n'a pas commencé, et il est là. */
export function validerOffreExistante(data: QuestBlockData, presentIds: readonly string[]): { ok: true } | { ok: false; raison: RefusDeQuete } {
  if (data.state !== "not_started") return { ok: false, raison: "deja_commencee" };
  if (data.giver?.kind !== "entity" || !presentIds.includes(data.giver.id)) return { ok: false, raison: "donneur_absent" };
  return { ok: true };
}

/**
 * ADR 0128 — l'XP d'une quête inventée, chiffrée par le moteur selon l'enjeu
 * que l'IA a choisi dans la liste fermée et le niveau du personnage : une
 * part du chemin vers le niveau suivant (un dixième, un quart, la moitié).
 * Toujours un peu d'XP, même pour une petite quête (choix de l'auteur, 28
 * novembre). La récompense matérielle, elle, ne se chiffre pas ici : elle se
 * négocie avec le donneur (V3.2-116), ou vient d'une affiche ou d'une
 * quête écrite dans le wiki. Valeurs choisies à l'œil : le Guide du maître
 * 2024 laisse la récompense d'une quête au MJ.
 */
const PART_DU_NIVEAU: Record<QuestStakes, number> = { modeste: 0.1, serieux: 0.25, grand: 0.5 };

export function recompensesSelonEnjeu(stakes: QuestStakes, niveau: number): QuestReward[] {
  const n = Math.max(1, Math.min(20, Math.floor(niveau)));
  const plancher = XP_LEVEL_THRESHOLDS[n - 1] ?? 0;
  const plafond = XP_LEVEL_THRESHOLDS[n];
  // Au niveau 20 il n'y a plus de niveau suivant : la part se prend sur le dernier palier.
  const ecart = plafond === undefined ? (XP_LEVEL_THRESHOLDS[19] ?? 0) - (XP_LEVEL_THRESHOLDS[18] ?? 0) : plafond - plancher;
  const xp = Math.max(1, Math.round(ecart * PART_DU_NIVEAU[stakes]));
  return [{ id: "recompense-xp", text: `${xp} XP`, grant: { kind: "xp", amount: xp } }];
}

/** Le bloc `quest` d'une quête inventée, prêt à écrire : pas commencée, ses étapes non cochées. */
export function construireQueteProposee(
  valide: { title: string; objectives: string[] },
  params: { giverId: string; rewards: QuestReward[]; newId: () => string }
): QuestBlockData {
  return {
    __v: 1,
    state: "not_started",
    giver: { kind: "entity", id: params.giverId },
    objectives: valide.objectives.map((text) => ({ id: params.newId(), text, done: false })),
    rewards: params.rewards,
    prerequisites: [],
  };
}

/**
 * « J'accepte », « je refuse » : la personne qui joue répond à l'offre par une
 * phrase, comme par le bouton de la carte. Lecture d'un lexique fermé, jamais
 * d'un modèle. Le refus se lit d'abord : « je n'accepte pas » est un refus.
 */
const REFUS = /\b(je refuse|je n'accepte pas|je ne l'accepte pas|non merci|sans moi|je decline|je ne peux pas accepter|pas question|je passe mon tour)\b/;
const ACCORD = /\b(j'accepte|je l'accepte|j'accepte la quete|c'est d'accord|marche conclu|je m'en charge|je m'en occupe|j'en suis|compte sur moi|comptez sur moi|topons la|tope la)\b/;

export function reponseDansLaPhrase(phrase: string): "accept" | "refuse" | null {
  const t = normalizeForMatching(phrase).replace(/[’`]/g, "'");
  if (REFUS.test(t)) return "refuse";
  if (ACCORD.test(t)) return "accept";
  return null;
}

/** Accepter fait passer la quête en cours ; refuser la laisse pas commencée, pour qu'on puisse la reproposer plus tard. */
export function repondreALOffre(data: QuestBlockData, decision: "accept" | "refuse"): { ok: true; data: QuestBlockData } | { ok: false; raison: "pas_en_attente" } {
  if (data.state !== "not_started") return { ok: false, raison: "pas_en_attente" };
  return { ok: true, data: decision === "accept" ? { ...data, state: "in_progress" } : data };
}

export type EtatOffre = "en_attente" | "acceptee" | "refusee";

export interface OffreDuJournal {
  eventId: string;
  blockId: string;
  entityId: string;
  title: string;
}

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Les événements encore vivants (ni défaits, ni annulation), dans l'ordre du journal. */
function vivants(events: readonly JournalEvent[]): JournalEvent[] {
  const defaits = undoneEventIds(events);
  return [...events].sort((a, b) => a.seq - b.seq).filter((e) => !defaits.has(e.id) && !(e.kind === "system" && estObjet(e.payload.undo_turn)));
}

function lireOffre(e: JournalEvent): OffreDuJournal | null {
  const o = e.payload.quest_offer;
  if (e.kind !== "world_update" || !estObjet(o) || typeof o.block_id !== "string" || typeof o.entity_id !== "string") return null;
  return { eventId: e.id, blockId: o.block_id, entityId: o.entity_id, title: typeof o.title === "string" ? o.title : "" };
}

function lireDecision(e: JournalEvent): { blockId: string; decision: "accepted" | "refused" } | null {
  const c = e.payload.quest_change;
  if (e.kind !== "world_update" || !estObjet(c) || typeof c.block_id !== "string") return null;
  return c.decision === "accepted" || c.decision === "refused" ? { blockId: c.block_id, decision: c.decision } : null;
}

/**
 * L'état de chaque carte d'offre du fil, par événement : la première
 * réponse vivante qui la suit la ferme. Une réponse défaite par « Annuler ce
 * tour » rouvre la carte ; une offre défaite disparaît.
 */
export function etatDesOffres(events: readonly JournalEvent[]): Map<string, EtatOffre> {
  const etats = new Map<string, EtatOffre>();
  const ouvertes = new Map<string, string>(); // bloc → événement de l'offre en attente
  for (const e of vivants(events)) {
    const offre = lireOffre(e);
    if (offre) {
      etats.set(offre.eventId, "en_attente");
      ouvertes.set(offre.blockId, offre.eventId);
      continue;
    }
    const d = lireDecision(e);
    const eventId = d ? ouvertes.get(d.blockId) : undefined;
    if (d && eventId) {
      etats.set(eventId, d.decision === "accepted" ? "acceptee" : "refusee");
      ouvertes.delete(d.blockId);
    }
  }
  return etats;
}

/** Les offres encore sans réponse, la plus ancienne d'abord : ce à quoi « j'accepte » répond. */
export function offresEnAttente(events: readonly JournalEvent[]): OffreDuJournal[] {
  const etats = etatDesOffres(events);
  return vivants(events)
    .map(lireOffre)
    .filter((o): o is OffreDuJournal => o !== null && etats.get(o.eventId) === "en_attente");
}
