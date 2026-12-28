import type { ChoixDeTable } from "@/src/core/rules/tirageAuChoix";
import { posterActionFiche } from "@/lib/ui/ficheDesApi";
import type { EtatPageDesNoms, LienDePerception } from "@/lib/ui/pacteDeLaChaine";
import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";
import type { CibleResultat } from "@/lib/ui/activationFiche";

/**
 * V3.1-131 : l'appel du bouton « Utiliser » d'une capacité de la fiche. Il part
 * d'un geste (le toucher du bouton), jamais d'un chargement après affichage
 * (docs/CABLAGE.md §6). Le serveur vérifie, lance les dés et applique ; un refus
 * lève une `ErreurLancer` dont le message (le champ `error` de la réponse) est
 * affiché tel quel.
 */

export interface DemandeActivation {
  campaignId: string;
  /** La clé de la fiche de règle qui porte l'activation. */
  ruleKey: string;
  activationId: string;
  variantId: string | null;
  /** Vide pour une activation qui vise celui qui la joue. */
  targetParticipantIds: string[];
  /** V3.1-170 (ADR 0077) : la zone posée sur le plan (mètres) ; le serveur en calcule les cibles. */
  area?: { point?: { x: number; y: number }; aim?: { x: number; y: number } };
  /** V4-113 (C12) : le point d'arrivée d'une téléportation (mètres) ; le serveur vérifie portée, espace libre et vue. */
  destination?: { x: number; y: number };
  /** V3.1-166 : `ruleKey` est un sort ; l'emplacement dépensé et l'option de lancement d'une aptitude. */
  spell?: { slotLevel: number; castOption?: { ruleKey: string; optionId: string } };
  /** V4-122 : la forme choisie (Appel de familier) ; le serveur la revérifie. */
  creature?: string;
  /** V3.1-182 : la quantité choisie (Imposition des mains) ; le serveur la borne. */
  amount?: number;
  /** V4-146 : les états retirés du même geste (Toucher réparateur) ; le serveur les revérifie. */
  retraits?: string[];
  /** V4-108 : les participants que la zone épargne (Esprits gardiens), cochés avant de lancer. */
  sparedParticipantIds?: string[];
  /** V4-197 (Châtiment d'exaltation, esquisse A) : `{}` tire le total ; `parts` (par participant) le répartit. */
  partage?: { parts?: Record<string, number> };
  /** V4-197 (Arme occulte) : la ligne du sac à lier ou à convoquer, et l'arme liée à laquelle on renonce ; le serveur revérifie le sac. */
  objetDuSac?: string;
  /** V4-197 (Égide arcanique) : l'emplacement qu'une aptitude dépense, et la suite d'un sort (le niveau de son emplacement). */
  emplacement?: number;
  apresUnSort?: { niveau: number };
  renonce?: string;
  /** V4-197 (Chaos maîtrisé) : le dé gardé d'un double tirage, l'un des deux que le serveur a lancés. */
  tirageGarde?: number;
}

export interface ReponseActivation {
  ok: true;
  targets: CibleResultat[];
  changes: string[];
  applied: { bearer: string; label: string }[];
  used: Record<string, number>;
  /** V3.1-166 : le budget du tour est dépassé ; un avertissement, jamais un blocage (ADR 0029). */
  overBudget?: boolean;
  /** V4-147 : ce que l'activation a fait bouger ; la table l'annonce, rien ne bouge d'office. */
  annonces?: AnnonceDeDeplacement[];
  /** V4-197 (Chaos maîtrisé) : deux dés tirés, l'un à garder ; rien de la table ne s'est appliqué. */
  tirageAuChoix?: ChoixDeTable;
  /** V4-197 (esquisse A) : le total tiré, à répartir ; rien n'est encore dépensé. */
  partage?: { total: number; parts: Record<string, number> };
  /** V4-118 (H4) : une réserve de dégâts lancée, à répartir avant « Infliger » ; ses dégâts ne sont pas encore appliqués. */
  reserve?: ReserveARepartir;
}

/** V4-118 (H4, esquisse table A) : la réserve lancée au jet, telle que le serveur la rend (jeton signé, parts par défaut). */
export interface ReserveARepartir {
  jeton: string;
  /** Le nom de la capacité ou du sort, pour l'étiquette de la carte. */
  label: string;
  total: number;
  plafond: number | null;
  cibles: { participantId: string; label: string; part: number }[];
}

/** V4-118 (H4) : « Infliger » la réserve répartie. Un refus lève une `ErreurLancer`. */
export async function infligerLaReserve(entityId: string, corps: { campaignId: string; jeton: string; parts: Record<string, number> }, parDefaut: string): Promise<{ ok: true; changes: string[] }> {
  return posterActionFiche(entityId, "reserve", corps, parDefaut);
}

/** V4-108 : l'événement de la fenêtre qui dit qu'un effet vient d'être posé ; le plan relit alors ses zones (`useZonesDurables`). */
export const EFFETS_POSES = "creadonjon:effets-poses";

export async function activerRegle(entityId: string, demande: DemandeActivation, parDefaut: string): Promise<ReponseActivation> {
  const reponse = await posterActionFiche<ReponseActivation>(entityId, "activate", demande, parDefaut);
  // Un geste, une lecture : le plan ouvert dans cette fenêtre montre la zone dès le lancement, sans attendre un pas ni le tour suivant.
  if (reponse.applied.length > 0 && typeof window !== "undefined") window.dispatchEvent(new Event(EFFETS_POSES));
  return reponse;
}

/** V4-137 : le geste de la carte « Arme de pacte » ; `type: null` garde le type de dégâts de l'arme. Un refus lève une `ErreurLancer`. */
export type DemandeArmeDePacte =
  | { geste: "invoquer"; campaignId: string; weaponKey: string; type: "necrotic" | "psychic" | "radiant" | null }
  | { geste: "lier"; campaignId: string; itemId: string; type: "necrotic" | "psychic" | "radiant" | null }
  | { geste: "rompre"; campaignId: string };

export async function armeDePacte(entityId: string, corps: DemandeArmeDePacte, parDefaut: string): Promise<{ ok: true; itemId: string | null; changes: string[] }> {
  return posterActionFiche(entityId, "pact-weapon", corps, parDefaut);
}

/** V4-138 : la page des noms du Présent des sauveurs. Lire rend l'état complet ; inscrire et effacer rendent les noms, puis la carte relit. Un refus lève une `ErreurLancer`. */
export async function lirePageDesNoms(entityId: string, campaignId: string, parDefaut: string): Promise<EtatPageDesNoms> {
  return posterActionFiche(entityId, "names-page", { geste: "lire", campaignId }, parDefaut);
}

export async function gestePageDesNoms(entityId: string, corps: { geste: "inscrire" | "effacer"; campaignId: string; nameEntityId: string }, parDefaut: string): Promise<{ ok: boolean; noms: { id: string; name: string }[] }> {
  return posterActionFiche(entityId, "names-page", corps, parDefaut);
}

/** V4-138 : le lien de la Perception transférée de ce personnage (`null` : aucun), lu à la demande. */
export async function lienDePerception(entityId: string, campaignId: string, parDefaut: string): Promise<LienDePerception | null> {
  const r = await posterActionFiche<{ lie: LienDePerception | null }>(entityId, "gaze-link", { campaignId }, parDefaut);
  return r.lie;
}

/** V4-132 (modèle de V4-94) : enduire une arme tenue d'une dose de poison du sac ; le serveur revérifie tout. Un refus lève son message. */
export async function enduireUneArme(entityId: string, corps: { campaignId: string; doseId: string; armeId: string }, parDefaut: string): Promise<{ fait: string; over: boolean }> {
  return posterActionFiche(entityId, "coat", corps, parDefaut);
}
