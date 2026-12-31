import { lireUnRang, RANGS, type Rang } from "./rangs";
import { vivants } from "./soloQuests";
import type { JournalEvent } from "./turnUndo";

/**
 * V4-353 (`specs/societes.md` §11.5) — le registre : le rang d'une personne,
 * relu dans le journal de la partie. Une affiche prise y porte `guild` ; son
 * issue est l'événement de quête qui existe déjà. Annuler un tour l'efface,
 * donc fait redescendre. Module PUR.
 */
export interface AfficheAuJournal {
  rank: Rang;
  /** Ce qui a été déposé, en cuivre. */
  deposit_cp: number;
  /** La ville de la maison qui l'a donnée. */
  house: string;
  /** Le dernier jour pour la finir. */
  until?: number;
  /** L'objet confié avec elle. */
  entrusts?: string;
  /** V4-354 : qui la guilde envoie observer, quand c'est l'épreuve du rang. */
  observer?: string;
  /** Un panneau : personne ne tient de registre, donc aucun point. */
  unregistered?: true;
}

export function lireLAffiche(v: unknown): AfficheAuJournal | null {
  if (typeof v !== "object" || v === null) return null;
  const x = v as Record<string, unknown>;
  const rank = lireUnRang(x.rank);
  if (rank === null || typeof x.house !== "string") return null;
  return { rank, house: x.house, deposit_cp: typeof x.deposit_cp === "number" && x.deposit_cp > 0 ? Math.floor(x.deposit_cp) : 0, ...(typeof x.until === "number" ? { until: x.until } : {}), ...(typeof x.entrusts === "string" ? { entrusts: x.entrusts } : {}), ...(typeof x.observer === "string" ? { observer: x.observer } : {}), ...(x.unregistered === true ? { unregistered: true as const } : {}) };
}

/** Ce qui arrive à la plaque, hors des quêtes. */
export type ChangementDePlaque = { kind: "enrolled"; /** Qui s'inscrit : la relève d'un personnage mort n'hérite pas de sa plaque. */ pc: string; house: string; name: string } | { kind: "named"; rank: Rang } | { kind: "broken"; reason: RaisonDePlaqueBrisee };
export const RAISONS_DE_PLAQUE_BRISEE = ["crime", "deserted_company", "false_plate"] as const;
export type RaisonDePlaqueBrisee = (typeof RAISONS_DE_PLAQUE_BRISEE)[number];

export interface AuRegistre {
  /** La maison d'inscription ; `null` : pas de plaque. */
  maison: { cityId: string; nom: string } | null;
  rang: Rang;
  points: number;
  /** Deux échecs de suite à son rang : une quête plus simple d'abord. */
  aLEpreuve: boolean;
  /** Les points y sont, il ne manque que l'épreuve de ce rang. */
  epreuveOuverte: Rang | null;
  brisee: RaisonDePlaqueBrisee | null;
}

export const PAS_INSCRIT: AuRegistre = { maison: null, rang: 0, points: 0, aLEpreuve: false, epreuveOuverte: null, brisee: null };

const ECHECS_DE_TROP = 2;
const objet = (v: unknown): Record<string, unknown> | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** Monte tant que les points suffisent, et s'arrête à un rang qui demande une épreuve. */
function monter(r: AuRegistre): AuRegistre {
  let rang = r.rang;
  for (;;) {
    const suivant = RANGS[rang + 1];
    if (!suivant || suivant.seuil === null || r.points < suivant.seuil) return { ...r, rang, epreuveOuverte: null };
    if (suivant.epreuve !== null) return { ...r, rang, epreuveOuverte: (rang + 1) as Rang };
    rang = (rang + 1) as Rang;
  }
}

/** Cette réussite est-elle l'épreuve qui manquait ? */
function epreuvePassee(r: AuRegistre, a: AfficheAuJournal): boolean {
  if (r.epreuveOuverte === null || a.rank < r.epreuveOuverte) return false;
  const quelle = RANGS[r.epreuveOuverte]!.epreuve;
  return (quelle === "observed" && a.observer !== undefined) || (quelle === "away" && a.house !== r.maison?.cityId);
}

export function auRegistre(events: readonly JournalEvent[], pc: string): AuRegistre {
  let r = PAS_INSCRIT;
  let echecs = 0;
  const prises = new Map<string, AfficheAuJournal>();
  for (const e of vivants(events)) {
    if (e.kind !== "world_update") continue;
    const plaque = objet(e.payload.guild_change);
    if (plaque?.kind === "enrolled" && plaque.pc !== pc) {
      // Une autre personne joue désormais, ou jouait alors : ce qui suit est à elle.
      r = PAS_INSCRIT;
      echecs = 0;
      prises.clear();
      continue;
    }
    if (plaque?.kind === "enrolled" && typeof plaque.house === "string" && r.maison === null) {
      r = { ...PAS_INSCRIT, maison: { cityId: plaque.house, nom: typeof plaque.name === "string" ? plaque.name : "" } };
      echecs = 0;
    } else if (plaque?.kind === "broken" && r.maison !== null) {
      r = { ...PAS_INSCRIT, brisee: RAISONS_DE_PLAQUE_BRISEE.find((x) => x === plaque.reason) ?? "crime" };
      prises.clear();
    } else if (plaque?.kind === "named" && r.maison !== null) {
      const rang = lireUnRang(plaque.rank);
      if (rang !== null && rang > r.rang) r = { ...r, rang, epreuveOuverte: null };
    }
    const c = objet(e.payload.quest_change);
    if (!c || typeof c.block_id !== "string") continue;
    const affiche = lireLAffiche(c.guild);
    if (c.decision === "accepted" && affiche) prises.set(c.block_id, affiche);
    const prise = prises.get(c.block_id);
    if (!prise || prise.unregistered || r.maison === null || (c.to !== "succeeded" && c.to !== "failed" && c.to !== "abandoned")) continue;
    prises.delete(c.block_id);
    const valeur = r.rang - prise.rank >= 2 ? 0 : RANGS[prise.rank]!.points;
    if (c.to === "succeeded") {
      const passee = epreuvePassee(r, prise);
      echecs = 0;
      r = monter({ ...r, points: r.points + valeur, aLEpreuve: false, ...(passee ? { rang: r.epreuveOuverte! } : {}) });
      continue;
    }
    const perdus = (RANGS[prise.rank]!.points * (c.to === "failed" ? 1 : 0.5)) / 2;
    if (c.to === "failed" && prise.rank >= r.rang) echecs += 1;
    r = monter({ ...r, points: Math.max(0, r.points - perdus), aLEpreuve: r.aLEpreuve || echecs >= ECHECS_DE_TROP });
  }
  return r;
}

/** Ce que porte l'affiche d'une quête prise et pas encore finie ; `null` : ce n'était pas une affiche. */
export function afficheDeLaQuete(events: readonly JournalEvent[], blockId: string): AfficheAuJournal | null {
  for (const e of vivants(events).reverse()) {
    const c = e.kind === "world_update" ? objet(e.payload.quest_change) : null;
    if (c?.block_id === blockId && c.decision === "accepted") return lireLAffiche(c.guild);
  }
  return null;
}
/** Celle d'une offre qui attend sa réponse. */
export function afficheDeLOffre(events: readonly JournalEvent[], blockId: string): AfficheAuJournal | null {
  for (const e of vivants(events).reverse()) {
    const o = e.kind === "world_update" ? objet(e.payload.quest_offer) : null;
    if (o?.block_id === blockId) return lireLAffiche(o.guild);
  }
  return null;
}

/** Le délai d'une quête prise au tableau : jusqu'au soir du dernier jour. */
export const echeanceDe = (a: Pick<AfficheAuJournal, "until">): { day: number; hour: number; minute: number } | undefined => (a.until === undefined ? undefined : { day: a.until, hour: 23, minute: 59 });

/** Ce qu'une issue change au registre : ce que la guilde en dit tout de suite. */
export function suiteAuRegistre(events: readonly JournalEvent[], pc: string, issue: { blockId: string; to: "succeeded" | "failed" | "abandoned" }): { avant: AuRegistre; apres: AuRegistre } {
  const apres: JournalEvent = { id: "issue", seq: (events.at(-1)?.seq ?? 0) + 1, kind: "world_update", actor: "system", payload: { quest_change: { block_id: issue.blockId, to: issue.to } } };
  return { avant: auRegistre(events, pc), apres: auRegistre([...events, apres], pc) };
}
