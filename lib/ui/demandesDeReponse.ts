import { attenteDeReponse, type DemandeSauvegarde } from "@/lib/ui/sauvegardes";
import type { OffreDuCombat } from "@/lib/ui/offresOpportunite";
import type { ReactionDuCombat } from "@/lib/ui/offresReaction";
import type { PretDuCombat } from "@/lib/ui/pretsTable";

/**
 * V4-162 — les demandes faites à un PJ, vues du côté du MJ : le bandeau doré en bas du plan, la pastille de
 * la ligne du PJ, et la fenêtre « Répondre à sa place ». Pur : aucune lecture, tout vient de ce que le
 * tracker a déjà (offres du tour, sauvegardes demandées, participants). Un monstre ne demande rien à personne :
 * seules les demandes dont la personne qui répond est un PJ sont listées.
 *
 * Les actions préparées (V4-67) s'y ajoutent : seul le MJ les déclenche, mais il doit les voir sans ouvrir
 * l'onglet « En attente » ; celles d'un monstre comptent aussi, puisque c'est encore le MJ qui décide.
 */

export type GenreDeDemande = "opportunite" | "reaction" | "sauvegarde" | "pret";

export interface DemandeDuBandeau {
  /** Stable d'un rendu à l'autre : sert de clé et de lien entre le bandeau et la fenêtre. */
  id: string;
  genre: GenreDeDemande;
  /** La ligne du PJ concerné (celle qui reçoit la pastille). */
  participantId: string;
  /** Le nom du PJ. */
  qui: string;
  /** Ce qui se passe : la créature qui part, celle qui frappe, ou la sauvegarde demandée. */
  objet: string;
}

interface Ligne {
  id: string;
  label: string;
  source_kind: string;
}

export function demandesDuBandeau(p: {
  participants: readonly Ligne[];
  offres: readonly OffreDuCombat[];
  reactions: readonly ReactionDuCombat[];
  sauvegardes: readonly DemandeSauvegarde[];
  /** Les actions préparées à rappeler pendant le tour de `actif` (son nom devient l'objet). */
  prets?: readonly PretDuCombat[];
  actif?: string | null;
}): DemandeDuBandeau[] {
  const pj = new Map(p.participants.filter((l) => l.source_kind === "entity").map((l) => [l.id, l.label]));
  const liste: DemandeDuBandeau[] = [];
  for (const o of p.offres) {
    const qui = pj.get(o.reactorId);
    if (qui !== undefined) liste.push({ id: idDOffre(o), genre: "opportunite", participantId: o.reactorId, qui, objet: o.partant });
  }
  for (const r of p.reactions) {
    const qui = pj.get(r.reactorId);
    if (qui !== undefined) liste.push({ id: idDeReaction(r), genre: "reaction", participantId: r.reactorId, qui, objet: r.source });
  }
  for (const d of p.sauvegardes) {
    const ligne = p.participants.find((l) => l.id === d.target_id);
    if (!ligne) continue;
    if (ligne.source_kind !== "entity" && attenteDeReponse(d, ligne.label).qui === "mj") continue;
    liste.push({ id: idDeSauvegarde(d), genre: "sauvegarde", participantId: ligne.id, qui: ligne.label, objet: d.label });
  }
  for (const r of p.prets ?? []) {
    if (!p.actif) break;
    liste.push({ id: idDePret(r), genre: "pret", participantId: r.holderId, qui: r.holder, objet: p.actif });
  }
  return liste;
}

export const idDOffre = (o: Pick<OffreDuCombat, "reactorId" | "moverId">) => `opp:${o.reactorId}:${o.moverId}`;
export const idDeReaction = (r: Pick<ReactionDuCombat, "reactorId" | "regle" | "sourceId">) => `rea:${r.reactorId}:${r.regle}:${r.sourceId}`;
export const idDePret = (r: Pick<PretDuCombat, "holderId">) => `pret:${r.holderId}`;
export const idDeSauvegarde = (d: Pick<DemandeSauvegarde, "id">) => `sav:${d.id}`;

/** Les lignes du plan qui portent la pastille dorée. */
export function participantsARepondre(demandes: readonly DemandeDuBandeau[]): Set<string> {
  return new Set(demandes.map((d) => d.participantId));
}

/** La première réponse gagne : le serveur refuse la seconde par un 409 (sauvegarde `not_pending`, offre `plus_en_attente`). */
export function estUnRefusDejaRepondu(statut: number | null | undefined): boolean {
  return statut === 409;
}

/** Une réponse refusée par la route : garde le code HTTP pour reconnaître « déjà répondu ». */
export class ErreurDeReponse extends Error {
  readonly statut: number;
  constructor(message: string, statut: number) {
    super(message);
    this.name = "ErreurDeReponse";
    this.statut = statut;
  }
}

/** Ce qui s'affiche au lieu de la fenêtre quand l'autre côté a répondu le premier (clé de `messages/`). */
export function cleDuRefus(cote: "mj" | "joueuse"): "dejaRepondu.mj" | "dejaRepondu.joueuse" {
  return cote === "mj" ? "dejaRepondu.joueuse" : "dejaRepondu.mj";
}
