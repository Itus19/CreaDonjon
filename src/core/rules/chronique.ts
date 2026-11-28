import { undoneEventIds, type JournalEvent } from "./turnUndo";

/**
 * ADR 0124 — La chronique d'une vie : ce que l'écran de fin montre, tiré du
 * journal de la partie, sans IA. Les lieux et les personnes viennent des
 * scènes relevées au début de chaque tour (`undo_before.scene`), les combats
 * des événements `combat` qui passent à « running », les faits marquants des
 * faits du moteur qui terminent un combat ou disent le sort du vaincu.
 * Ce qu'une annulation a défait n'y entre pas. Pur.
 */

export type MomentDeVie =
  | { jour: number | null; sorte: "arrivee"; lieuId: string }
  | { jour: number | null; sorte: "combat" }
  | { jour: number | null; sorte: "fait"; texte: string };

export interface Chronique {
  jourDebut: number | null;
  jourFin: number | null;
  /** Les lieux, dans l'ordre où le personnage les a vus. */
  lieux: string[];
  /** Les personnes croisées dans ses scènes, lui exclu. */
  personnes: string[];
  /** Les combats qu'il a livrés (identifiants). */
  combats: string[];
  moments: MomentDeVie[];
}

interface SceneLue {
  locationId?: unknown;
  time?: { day?: unknown } | null;
  present?: unknown;
}

/** Les faits du moteur qui méritent la chronique (`soloNpcTurns`, `soloDowned`) : la fin d'un combat, le sort du vaincu. */
const FAIT_MARQUANT = /^Le combat est terminé|\b(détrousse|ligote|achève|emmène)\b/;

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function chroniqueDuJournal(events: readonly JournalEvent[], params: { pjId: string; maintenant: SceneLue | null }): Chronique {
  const defaits = undoneEventIds(events);
  const vivants = [...events].sort((a, b) => a.seq - b.seq).filter((e) => !defaits.has(e.id) && !(e.kind === "system" && estObjet(e.payload.undo_turn)));
  const lieux: string[] = [];
  const personnes: string[] = [];
  const combats: string[] = [];
  const moments: MomentDeVie[] = [];
  let jourDebut: number | null = null;
  let jour: number | null = null;
  let lieu: string | null = null;

  const lireScene = (s: SceneLue) => {
    if (typeof s.time?.day === "number") {
      jour = s.time.day;
      jourDebut ??= s.time.day;
    }
    if (typeof s.locationId === "string" && s.locationId !== lieu) {
      lieu = s.locationId;
      if (!lieux.includes(lieu)) lieux.push(lieu);
      moments.push({ jour, sorte: "arrivee", lieuId: lieu });
    }
    if (Array.isArray(s.present)) {
      for (const p of s.present) {
        const id = estObjet(p) ? p.entityId : null;
        if (typeof id === "string" && id !== params.pjId && !personnes.includes(id)) personnes.push(id);
      }
    }
  };

  for (const e of vivants) {
    const avant = e.payload.undo_before;
    if (estObjet(avant) && estObjet(avant.scene)) lireScene(avant.scene as SceneLue);
    if (e.kind === "combat" && typeof e.payload.combatId === "string" && estObjet(e.payload.after) && e.payload.after.status === "running" && !combats.includes(e.payload.combatId)) {
      combats.push(e.payload.combatId);
      moments.push({ jour, sorte: "combat" });
    }
    for (const cle of ["facts", "changes_text"] as const) {
      const textes = e.payload[cle];
      if (!Array.isArray(textes)) continue;
      for (const t of textes) if (typeof t === "string" && FAIT_MARQUANT.test(t)) moments.push({ jour, sorte: "fait", texte: t });
    }
  }
  if (params.maintenant) lireScene(params.maintenant);

  return { jourDebut, jourFin: jour, lieux, personnes, combats, moments };
}
