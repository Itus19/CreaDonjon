import type { RemoteFeedMessage, WaitingEntry } from "@/src/core/remote/feed";
import type { EntreeJournal } from "./ecranBataille";

/**
 * V4-165 — la logique PURE du fil unique du jeu à distance en combat : les
 * messages de la table (`session_events` du canal distant) et les événements
 * du combat dans UNE liste, ce qui reste à lire et qui on attend. Aucun réseau
 * ici : les messages viennent de la vue du jeu à distance, les événements du
 * fil que l'écran de bataille lit déjà.
 */

export type ElementDuFil =
  | { kind: "message"; id: string; quand: string; message: RemoteFeedMessage }
  | { kind: "combat"; id: string; quand: string; entree: EntreeJournal };

/**
 * Les deux listes dans l'ordre du temps. Le fil du combat relit AUSSI les jets
 * de la table (même journal de session) : un événement dont l'identifiant est
 * celui d'un message est écarté, pour qu'un jet ne s'affiche pas deux fois.
 * À la même date, le message passe avant l'événement.
 */
export function melerFil(messages: readonly RemoteFeedMessage[], entrees: readonly EntreeJournal[]): ElementDuFil[] {
  const connus = new Set(messages.map((x) => x.id));
  const tous: ElementDuFil[] = [
    ...messages.map((message): ElementDuFil => ({ kind: "message", id: message.id, quand: message.createdAt, message })),
    ...entrees.filter((x) => !connus.has(x.id)).map((entree): ElementDuFil => ({ kind: "combat", id: entree.id, quand: entree.quand, entree })),
  ];
  // Le tri de JavaScript est stable : à égalité, l'ordre de construction (les messages d'abord) tient.
  return tous.sort((a, b) => Date.parse(a.quand) - Date.parse(b.quand));
}

/** Les messages des autres posés après le dernier que la personne a vu (sa saisie ne compte jamais). */
export function nonLusDuFil(feed: readonly RemoteFeedMessage[], vuJusqua: number): number {
  return feed.filter((x) => !x.mine && x.seq > vuJusqua).length;
}

/** Le dernier mot écrit par quelqu'un d'autre : la ligne « dernier message » sous le plan. Une réponse de jet n'a pas de texte, elle est sautée. */
export function dernierMessage(feed: readonly RemoteFeedMessage[]): { auteur: string; texte: string; seq: number } | null {
  for (let i = feed.length - 1; i >= 0; i--) {
    const x = feed[i];
    if (!x.mine && x.text.trim() !== "") return { auteur: x.authorName, texte: x.text, seq: x.seq };
  }
  return null;
}

/** Les noms dont la table attend un jet ou une réponse (la pastille « Attend : … ») ; ceux qui attendent le MJ n'y sont pas. */
export function quiOnAttend(waiting: readonly WaitingEntry[]): string[] {
  return waiting.filter((w) => w.reason !== "waits_for_gm").map((w) => w.name);
}
