import { undoneEventIds, type JournalEvent } from "./turnUndo";

/**
 * ADR 0124 — La vie du personnage en chiffres, pour l'écran de fin : tirée
 * des jets du personnage gardés au journal (`roll` d'acteur `player`), sans
 * IA. Une attaque porte `weapon`, `verdict` et `damage` ; un test porte
 * `check.what` et `check.verdict` (sans DD : ni réussi ni raté, il ne compte
 * pas). Ce qu'une annulation a défait n'y entre pas. Pur.
 */

export interface VieEnChiffres {
  /** L'arme la plus utilisée ; à égalité, la première employée. */
  armeFavorite: { nom: string; fois: number } | null;
  attaques: number;
  touches: number;
  critiques: number;
  /** Les dégâts du coup au but le plus fort. */
  plusGrosCoup: number | null;
  /** Les dégâts de tous les coups au but. */
  degats: number;
  competenceFavorite: { nom: string; fois: number } | null;
  /** Les tests qui avaient un DD. */
  tests: number;
  testsReussis: number;
  /** Le plus long enchaînement de tests ratés, puis réussis. */
  pireSerie: number;
  meilleureSerie: number;
  /** Les tours que la personne a joués (une action ou un jet). */
  tours: number;
  /** Les annulations de tour encore valables. */
  retours: number;
}

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Le nom le plus fréquent ; `Map` garde l'ordre d'insertion, donc à égalité le premier vu l'emporte. */
function favori(compte: Map<string, number>): { nom: string; fois: number } | null {
  let best: { nom: string; fois: number } | null = null;
  for (const [nom, fois] of compte) if (!best || fois > best.fois) best = { nom, fois };
  return best;
}

export function vieEnChiffres(events: readonly JournalEvent[]): VieEnChiffres {
  const defaits = undoneEventIds(events);
  const vivants = [...events].sort((a, b) => a.seq - b.seq).filter((e) => !defaits.has(e.id));
  const armes = new Map<string, number>();
  const competences = new Map<string, number>();
  const v: VieEnChiffres = { armeFavorite: null, attaques: 0, touches: 0, critiques: 0, plusGrosCoup: null, degats: 0, competenceFavorite: null, tests: 0, testsReussis: 0, pireSerie: 0, meilleureSerie: 0, tours: 0, retours: 0 };
  let ratesDeSuite = 0;
  let reussisDeSuite = 0;

  for (const e of vivants) {
    if (e.kind === "system" && estObjet(e.payload.undo_turn)) v.retours += 1;
    if (e.actor !== "player" || (e.kind !== "player_action" && e.kind !== "roll")) continue;
    v.tours += 1;
    if (e.kind !== "roll") continue;
    const p = e.payload;

    if (estObjet(p.attack)) {
      v.attaques += 1;
      if (typeof p.weapon === "string" && p.weapon) armes.set(p.weapon, (armes.get(p.weapon) ?? 0) + 1);
      if (p.attack.critical === true) v.critiques += 1;
      if (p.verdict === "hit") {
        v.touches += 1;
        const d = estObjet(p.damage) && typeof p.damage.total === "number" ? p.damage.total : null;
        if (d !== null) {
          v.degats += d;
          v.plusGrosCoup = Math.max(v.plusGrosCoup ?? 0, d);
        }
      }
    }

    if (estObjet(p.check)) {
      if (typeof p.check.what === "string" && p.check.what) competences.set(p.check.what, (competences.get(p.check.what) ?? 0) + 1);
      if (p.check.verdict === "success" || p.check.verdict === "fail") {
        v.tests += 1;
        const ok = p.check.verdict === "success";
        if (ok) v.testsReussis += 1;
        reussisDeSuite = ok ? reussisDeSuite + 1 : 0;
        ratesDeSuite = ok ? 0 : ratesDeSuite + 1;
        v.meilleureSerie = Math.max(v.meilleureSerie, reussisDeSuite);
        v.pireSerie = Math.max(v.pireSerie, ratesDeSuite);
      }
    }
  }
  v.armeFavorite = favori(armes);
  v.competenceFavorite = favori(competences);
  return v;
}
