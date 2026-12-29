import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";
import type { Obstacle } from "@/src/core/rules/obstaclesDuCombat";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";
import type { CombatDetail, ParticipantCharacteristics } from "@/src/server/services/combats";
import type { PlayerTargetedRollInput, RemainingActionInput, TargetedRollInput } from "@/lib/combats/schemas";
import type { OptionsDesActions } from "@/src/server/services/combatActionsRestantes";
import type { ReponseJetCible } from "@/lib/ui/initiative";
import type { FamilierDuPacte } from "@/lib/ui/pacteDeLaChaine";
import type { Correction } from "@/src/core/rules/correctionsALaMain";

/**
 * Appels de l'outil Initiative (V3.1-38), sortis des composants : ils partent
 * tous d'un geste du MJ ou du signal temps réel (« relire »), jamais d'un
 * chargement après affichage. Le fichier n'a aucun effet de montage (cliquet
 * du câblage, docs/CABLAGE.md §6). Un échec lève une `ErreurInitiative` dont
 * le message est AFFICHÉ : rien n'est avalé.
 */

export class ErreurInitiative extends Error {}

const ENTETES_JSON = { "Content-Type": "application/json" };

async function appeler<T>(url: string, init: RequestInit, parDefaut: string): Promise<T> {
  const res = await fetch(url, init);
  const corps: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message = corps && typeof corps === "object" && typeof (corps as { error?: unknown }).error === "string" ? (corps as { error: string }).error : parDefaut;
    throw new ErreurInitiative(message);
  }
  return corps as T;
}

function post<T>(url: string, corps: object | undefined, parDefaut: string): Promise<T> {
  return appeler<T>(url, { method: "POST", headers: ENTETES_JSON, body: JSON.stringify(corps ?? {}) }, parDefaut);
}

const base = (campaignId: string) => `/api/campaigns/${campaignId}/combats`;

// ---- le combat -----------------------------------------------------------------

/** Relit le combat et ses participants (signal temps réel, ou après un geste dont la réponse ne suffit pas). */
export function lireCombat(campaignId: string, combatId: string, parDefaut: string): Promise<CombatDetail> {
  return appeler<CombatDetail>(`${base(campaignId)}/${combatId}`, {}, parDefaut);
}

/** Les combats de la campagne, du plus récent au plus ancien (MJ seulement). */
export function listerCombats(campaignId: string, parDefaut: string): Promise<{ combats: CombatRow[] }> {
  return appeler<{ combats: CombatRow[] }>(base(campaignId), {}, parDefaut);
}

export function creerCombat(campaignId: string, parDefaut: string): Promise<CombatRow> {
  return post<CombatRow>(base(campaignId), { name: null, monsters: [] }, parDefaut);
}

export function supprimerCombat(campaignId: string, combatId: string, parDefaut: string): Promise<unknown> {
  return appeler<unknown>(`${base(campaignId)}/${combatId}`, { method: "DELETE" }, parDefaut);
}

export function renommerCombat(campaignId: string, combatId: string, name: string | null, parDefaut: string): Promise<CombatRow> {
  return appeler<CombatRow>(`${base(campaignId)}/${combatId}`, { method: "PATCH", headers: ENTETES_JSON, body: JSON.stringify({ name }) }, parDefaut);
}

/** Changement de statut par la route de détail : pas engagé, jets d'initiative, commencé ou terminé (pas « suspendu » : trois routes à part). */
export function changerStatut(campaignId: string, combatId: string, status: "draft" | "rolling" | "running" | "ended", parDefaut: string): Promise<CombatRow> {
  return appeler<CombatRow>(`${base(campaignId)}/${combatId}`, { method: "PATCH", headers: ENTETES_JSON, body: JSON.stringify({ status }) }, parDefaut);
}

/** « Round 1 » : le combat passe à « commencé ». */
export function commencerRound(campaignId: string, combatId: string, parDefaut: string): Promise<CombatRow> {
  return post<CombatRow>(`${base(campaignId)}/${combatId}/begin`, undefined, parDefaut);
}

export function terminerCombat(campaignId: string, combatId: string, parDefaut: string): Promise<CombatRow> {
  return post<CombatRow>(`${base(campaignId)}/${combatId}/end`, undefined, parDefaut);
}

/** « Quitter le combat » : suspendu, rien n'est perdu. */
export function suspendreCombat(campaignId: string, combatId: string, parDefaut: string): Promise<CombatRow> {
  return post<CombatRow>(`${base(campaignId)}/${combatId}/pause`, undefined, parDefaut);
}

/** « Reprendre tel quel » : même round, même tour. */
export function reprendreCombat(campaignId: string, combatId: string, parDefaut: string): Promise<CombatRow> {
  return post<CombatRow>(`${base(campaignId)}/${combatId}/resume`, undefined, parDefaut);
}

/** « Recommencer » : initiatives effacées, retour aux jets, round 0. */
export function recommencerCombat(campaignId: string, combatId: string, parDefaut: string): Promise<CombatRow> {
  return post<CombatRow>(`${base(campaignId)}/${combatId}/restart`, undefined, parDefaut);
}

export function changerTour(campaignId: string, combatId: string, direction: "next" | "previous", parDefaut: string): Promise<CombatRow> {
  return post<CombatRow>(`${base(campaignId)}/${combatId}/turn`, { direction }, parDefaut);
}

/** V4-170 (ADR 0177) : passer le tour qu'une joueuse a demandé de finir, si c'est bien le sien (jugé par le serveur). */
export function honorerFinDeTour(
  campaignId: string,
  combatId: string,
  parDefaut: string
): Promise<{ kind: "aucune" } | { kind: "perimee" } | { kind: "passee"; combat: CombatRow }> {
  return post(`${base(campaignId)}/${combatId}/turn/demande`, undefined, parDefaut);
}

export function annulerDerniereAction(campaignId: string, combatId: string, parDefaut: string): Promise<unknown> {
  return post<unknown>(`${base(campaignId)}/${combatId}/undo`, undefined, parDefaut);
}

/** Le serveur lance l'initiative de ces participants (un appel chacun, ensemble : règle 8, jamais dans le navigateur). */
/** V4-166 : l'initiative d'un PJ d'après le d20 jeté à la table ; le serveur ajoute son modificateur. */
export async function initiativeDuDeDeLaTable(campaignId: string, combatId: string, participantId: string, natural: number, parDefaut: string): Promise<void> {
  await post<unknown>(`${base(campaignId)}/${combatId}/roll-initiative`, { participantId, natural }, parDefaut);
}

export async function lancerInitiatives(campaignId: string, combatId: string, participantIds: readonly string[], parDefaut: string): Promise<void> {
  await Promise.all(participantIds.map((participantId) => post<unknown>(`${base(campaignId)}/${combatId}/roll-initiative`, { participantId }, parDefaut)));
}

// ---- les participants -----------------------------------------------------------

export interface CorrectifParticipant {
  initiative?: number;
  ac?: number;
  hpCurrent?: number;
  tempHp?: number;
  conditions?: string[];
  /** V4-105 (esquisse A) : l'état à source qu'on pose et la ligne qui l'inflige ; `null` : personne en particulier. */
  sourceDEtat?: { etat: string; sourceId: string | null };
  /** Renommage d'un adversaire. */
  label?: string;
  /** V4-146 (esquisse A) : « Dans l'aura de… », les lignes porteuses d'aura, remplacées en entier. */
  inAuraOf?: string[];
  /** V4-115 (F3) : les usages de la ligne après une action légendaire jouée à l'outil de dés (budget, verrou). */
  resourcesUsed?: Record<string, number>;
}

export function modifierParticipant(
  campaignId: string,
  combatId: string,
  participantId: string,
  correctif: CorrectifParticipant,
  note: string,
  parDefaut: string
): Promise<CombatParticipantRow> {
  return appeler<CombatParticipantRow>(
    `${base(campaignId)}/${combatId}/participants/${participantId}`,
    { method: "PATCH", headers: ENTETES_JSON, body: JSON.stringify({ ...correctif, note }) },
    parDefaut
  );
}

/** V4-160 : corriger un chiffre à la main (MJ). Valeur absolue ; aucune règle jouée ; le serveur écrit « À la main » au journal et rend la phrase. */
export async function corrigerALaMain(
  campaignId: string,
  combatId: string,
  participantId: string,
  correction: Correction,
  parDefaut: string
): Promise<string> {
  const r = await post<{ note: string }>(`${base(campaignId)}/${combatId}/participants/${participantId}/correction`, correction, parDefaut);
  return r.note;
}

/** V3.1-129 : « Recharge d6 » d'une capacité dépensée ; le serveur lance le dé et rend le jet (vide si rien à lancer). */
export function rechargerCapacite(
  campaignId: string,
  combatId: string,
  participantId: string,
  key: string,
  parDefaut: string
): Promise<{ rolls: { key: string; name: string; roll: number; recharged: boolean }[] }> {
  return post(`${base(campaignId)}/${combatId}/participants/${participantId}/recharge`, { key }, parDefaut);
}

export type AjoutParticipant =
  | { sourceKind: "entity"; entityId: string; isAlly: true }
  | { sourceKind: "statblock"; entryKey: string; label: string; isAlly: false }
  | { sourceKind: "custom"; label: string; isAlly: false; ac: number | null; hpMax: number | null };

export function ajouterParticipant(campaignId: string, combatId: string, ajout: AjoutParticipant, parDefaut: string): Promise<CombatParticipantRow> {
  return post<CombatParticipantRow>(`${base(campaignId)}/${combatId}/participants`, ajout, parDefaut);
}

export function retirerParticipant(campaignId: string, combatId: string, participantId: string, parDefaut: string): Promise<unknown> {
  return appeler<unknown>(`${base(campaignId)}/${combatId}/participants/${participantId}`, { method: "DELETE" }, parDefaut);
}

// ---- les actions d'un participant ----------------------------------------------------

export function lireCaracteristiques(campaignId: string, combatId: string, participantId: string, parDefaut: string): Promise<ParticipantCharacteristics> {
  return appeler<ParticipantCharacteristics>(`${base(campaignId)}/${combatId}/participants/${participantId}/characteristics`, {}, parDefaut);
}

/** Un bloc d'entité, tel que la route des blocs le rend (on n'y lit que le type et les données). */
export interface BlocEntiteLu {
  id: string;
  blockType: string;
  data: unknown;
}

/** Les blocs d'une entité (inventaire, sorts) — pour lister les armes équipées et les sorts préparés d'un PJ ou PNJ. */
export function lireBlocsEntite(entityId: string, parDefaut: string): Promise<BlocEntiteLu[]> {
  return appeler<BlocEntiteLu[]>(`/api/entities/${entityId}/blocks`, {}, parDefaut);
}

/** Un jet ciblé : le serveur lance, tranche et applique (règle 8). */
export function lancerJetCible(campaignId: string, combatId: string, corps: TargetedRollInput, parDefaut: string): Promise<ReponseJetCible> {
  return post<ReponseJetCible>(`${base(campaignId)}/${combatId}/targeted-roll`, corps, parDefaut);
}

/**
 * V3.1-107 : le jet ciblé d'une joueuse avec son PJ (`player-targeted-roll`). La
 * réponse est déjà filtrée (ni CA ni PV d'adversaire). Un refus (409 d'un sort à
 * sauvegarde, 503 du moteur sans clé) lève une `ErreurInitiative` dont le message
 * est AFFICHÉ tel quel.
 */
export function lancerJetCibleJoueur(campaignId: string, combatId: string, corps: PlayerTargetedRollInput, parDefaut: string): Promise<ReponseJetCible> {
  return post<ReponseJetCible>(`${base(campaignId)}/${combatId}/player-targeted-roll`, corps, parDefaut);
}

/** V4-161 : le MJ écrit toutes les cases d'obstacle du plan d'un bloc (« Valider ») : une requête, pas une par case. */
export function ecrireObstaclesDuPlan(campaignId: string, combatId: string, obstacles: readonly Obstacle[], parDefaut: string): Promise<{ count: number }> {
  return appeler<{ count: number }>(`${base(campaignId)}/${combatId}/obstacles`, { method: "PUT", headers: ENTETES_JSON, body: JSON.stringify({ obstacles }) }, parDefaut);
}

// ---- V3.1-184 : lumière et Se cacher ----------------------------------------------

/** La lumière du combat (réglée par le MJ) : le serveur recalcule le masquage des joueuses. */
export function changerLumiere(campaignId: string, combatId: string, lighting: "sunlight" | "bright" | "dim" | "dark", parDefaut: string): Promise<CombatRow> {
  return appeler<CombatRow>(`${base(campaignId)}/${combatId}`, { method: "PATCH", headers: ENTETES_JSON, body: JSON.stringify({ lighting }) }, parDefaut);
}

export interface ReponseSeCacher {
  ok: boolean;
  participantId: string;
  /** Le total du test de Discrétion, lancé par le serveur. */
  total: number;
  hidden: boolean;
  /** V4-183 : payé en action bonus (Ruse). */
  enBonus?: boolean;
  /** V4-183 : hors budget, l'action était déjà prise (signalé, pas bloqué). */
  over?: boolean;
}

/** « Se cacher » : le serveur lance le test de Discrétion (règle 8). Le MJ pour tous, une joueuse pour son PJ. */
export function seCacher(campaignId: string, combatId: string, participantId: string, parDefaut: string): Promise<ReponseSeCacher> {
  return post<ReponseSeCacher>(`${base(campaignId)}/${combatId}/hide`, { participantId }, parDefaut);
}

// ---- V4-66 : Esquiver, Se désengager, Foncer, Aider -------------------------------

export type ActionCommune = "dodge" | "disengage" | "dash" | "help";

export interface ReponseActionCommune {
  ok: boolean;
  participantId: string;
  action: ActionCommune;
  /** Payée en action bonus (Ruse). */
  enBonus: boolean;
  /** Hors budget : l'action était déjà prise (signalé, pas bloqué). */
  over: boolean;
  /** Un état interdit le geste (son nom) : rien n'a été joué. */
  interdit: string | null;
}

/** Une action commune : le MJ pour tous, une joueuse pour son PJ. Aider nomme l'allié. */
export function jouerActionCommune(campaignId: string, combatId: string, corps: { participantId: string; action: ActionCommune; allyParticipantId?: string }, parDefaut: string): Promise<ReponseActionCommune> {
  return post<ReponseActionCommune>(`${base(campaignId)}/${combatId}/common-action`, corps, parDefaut);
}

// ---- V4-197 : la Foulée féerique de l'esprit (Convocation de fée) ------------------------

export interface ReponseFouleeFeerique {
  ok: true;
  fait: string;
  humeur: "furibonde" | "rieuse" | "espiegle" | null;
  annonce: AnnonceDeDeplacement | null;
  maitreEntityId: string | null;
}

/** `foulee` : l'action Bonus et la pose de téléportation ; `humeur` : après elle, rieuse sur `cibleId`, ou espiègle. */
export function jouerFouleeFeerique(campaignId: string, combatId: string, corps: { participantId: string; etape: "foulee" | "humeur"; cibleId?: string }, parDefaut: string): Promise<ReponseFouleeFeerique> {
  return post<ReponseFouleeFeerique>(`${base(campaignId)}/${combatId}/fey-step`, corps, parDefaut);
}

/** V4-258 : le soin au contact d'une créature convoquée, une fois ; `fait` : la phrase du résultat. */
export function soignerParLaCreature(campaignId: string, combatId: string, corps: { participantId: string; cibleId: string }, parDefaut: string): Promise<{ ok: true; fait: string }> {
  return post<{ ok: true; fait: string }>(`${base(campaignId)}/${combatId}/summon-heal`, corps, parDefaut);
}

// ---- V4-188 : le combat monté (esquisse 1A) ---------------------------------------------

export type GesteDeSelle = "monter" | "descendre" | "dash" | "disengage" | "dodge" | "controlee" | "libre";

/** Monter (sur `montureId`), descendre, un ordre à la monture contrôlée, ou la bascule du MJ. `fait` : la phrase du résultat. */
export function jouerGesteDeSelle(campaignId: string, combatId: string, corps: { participantId: string; geste: GesteDeSelle; montureId?: string }, parDefaut: string): Promise<{ ok: true; fait: string }> {
  return post<{ ok: true; fait: string }>(`${base(campaignId)}/${combatId}/selle`, corps, parDefaut);
}

// ---- V4-90 : les actions qui restent (esquisse A) ---------------------------------------

export type ActionRestanteCorps = RemainingActionInput["action"];

export interface ReponseActionRestante {
  ok: true;
  /** La phrase du journal : ce qui s'est passé, en mots. */
  texte: string;
  over: boolean;
  interdit: string | null;
  jet: { total: number; dd: number; reussi: boolean } | null;
}

/** Ce que les menus proposent : les autres créatures (Influencer, Étudier) et les outils du sac (Utiliser). Lu à l'ouverture du menu. */
export function lireOptionsDesActions(campaignId: string, combatId: string, participantId: string, parDefaut: string): Promise<{ ok: true; options: OptionsDesActions }> {
  return appeler(`${base(campaignId)}/${combatId}/remaining-action?participantId=${encodeURIComponent(participantId)}`, {}, parDefaut);
}

/** Joue une action qui reste : le MJ pour tous, une joueuse pour son PJ. Le serveur lance le dé et fixe le DD. */
export function jouerActionRestante(campaignId: string, combatId: string, participantId: string, action: ActionRestanteCorps, parDefaut: string): Promise<ReponseActionRestante> {
  return post(`${base(campaignId)}/${combatId}/remaining-action`, { participantId, action }, parDefaut);
}

/** V4-185 : le MJ pose l'ordre des effets simultanés d'un monstre. */
export function poserOrdreDesEffets(campaignId: string, combatId: string, participantId: string, preference: "soins" | "degats" | "arrivee", parDefaut: string): Promise<unknown> {
  return appeler(`${base(campaignId)}/${combatId}/effect-order`, { method: "POST", headers: ENTETES_JSON, body: JSON.stringify({ participantId, preference }) }, parDefaut);
}

// ---- V4-67 : Se tenir prêt ------------------------------------------------------------

export type DeclencheurPret = "approche" | "attaque" | "sort" | "sortie";
export type ActionPrete = "attaque" | "recul" | "sort";

/** Préparer : le MJ pour tous, une joueuse pour son PJ. L'action du tour se paie. */
export function seTenirPret(campaignId: string, combatId: string, corps: { participantId: string; declencheur: DeclencheurPret; action: ActionPrete }, parDefaut: string): Promise<{ ok: boolean; over: boolean; interdit: string | null }> {
  return post(`${base(campaignId)}/${combatId}/ready`, { mode: "preparer", ...corps }, parDefaut);
}

/** Déclencher depuis le rappel du MJ, contre celui dont c'est le tour. */
export function declencherPret(campaignId: string, combatId: string, corps: { participantId: string; cibleId: string }, parDefaut: string): Promise<{ ok: boolean; faits: string[] }> {
  return post(`${base(campaignId)}/${combatId}/ready`, { mode: "declencher", ...corps }, parDefaut);
}

/** V3.1-184 : une joueuse lit la créature qu'elle pilote (bloc de stats et actions), au geste « Faire agir ». */
/** V4-138 : la réponse porte `familier` quand la créature est le familier d'un occultiste (Pacte de la chaîne). */
export type MaCreature = ParticipantCharacteristics & { familier?: FamilierDuPacte };

export function lireMaCreature(campaignId: string, combatId: string, participantId: string, parDefaut: string): Promise<MaCreature> {
  return appeler<MaCreature>(`${base(campaignId)}/${combatId}/participants/${participantId}/creature`, {}, parDefaut);
}
