import { undoneEventIds, type JournalEvent } from "./turnUndo";

/**
 * V3.2-67 (ADR 0120 §3) — Le déroulé d'un combat solo, round par round, lu
 * dans le journal de la séance.
 *
 * Le combat commence au tour qui l'a ouvert (`combat_opened_id`, ADR 0121).
 * Chaque tour des PNJ (`source: "npc_turns"`) porte depuis ce ticket le
 * combat qu'il joue (`combat_id`) et ferme un round ; le dernier porte
 * `combat_fini`. Ceux qui jouent avant le personnage au premier round
 * (`avant_le_pj`, V3.2-68) restent dans ce round, comme ceux qui jouent entre les deux tours d'un
 * Voleur (`second_tour`, V4-126). Les faits sont ceux que le fil montre déjà (`facts` d'un
 * tour, `changes_text` des PNJ) : aucun secret de plus. Ce qu'une annulation
 * a défait n'y entre pas.
 *
 * `null` quand le journal ne permet pas de le dérouler : pas de tour
 * d'ouverture, ou un combat fini avant ce ticket (aucun round marqué).
 *
 * Module PUR.
 */

export interface RoundDeCombat {
  round: number;
  faits: string[];
}

const textes = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : []);

export function derouleDuCombat(events: readonly JournalEvent[], combatId: string, enCours: boolean): RoundDeCombat[] | null {
  const defaits = undoneEventIds(events);
  const vivants = [...events].sort((a, b) => a.seq - b.seq).filter((e) => !defaits.has(e.id) && !(e.kind === "system" && typeof e.payload.undo_turn === "object"));
  const debut = vivants.findIndex((e) => e.payload.combat_opened_id === combatId);
  if (debut < 0) return null;

  const rounds: RoundDeCombat[] = [];
  let enAttente: string[] = [];
  let marque = false;
  for (const e of vivants.slice(debut)) {
    // Un autre combat ouvert : celui-ci est derrière.
    if (e !== vivants[debut] && typeof e.payload.combat_opened_id === "string" && e.payload.combat_opened_id !== combatId) break;
    if (e.payload.source === "npc_turns") {
      if (e.payload.combat_id !== combatId) {
        if (typeof e.payload.combat_id === "string") break;
        continue;
      }
      marque = true;
      // V3.2-68 : au premier round, ceux qui jouent avant le personnage ne ferment pas le round.
      // V4-126 : ceux d'entre les deux tours du Voleur non plus.
      if ((e.payload.avant_le_pj === true || e.payload.second_tour === true) && e.payload.combat_fini !== true) {
        enAttente.push(...textes(e.payload.changes_text));
        continue;
      }
      rounds.push({ round: rounds.length + 1, faits: [...enAttente, ...textes(e.payload.changes_text)] });
      enAttente = [];
      if (e.payload.combat_fini === true) return rounds;
      continue;
    }
    enAttente.push(...textes(e.payload.facts));
  }
  if (!enCours) return marque ? rounds : null;
  if (enAttente.length > 0) rounds.push({ round: rounds.length + 1, faits: enAttente });
  return rounds;
}
