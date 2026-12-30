import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { economieEnPastilles, initiativeDuPjLancee, vueDuCombatSolo, type LigneDeCombat, type ParticipantVu, type ZoneSolo } from "@/src/core/rules/combatSoloVue";
import { sortByInitiative } from "@/src/core/rules/combat";
import { derouleDuCombat, type RoundDeCombat } from "@/src/core/rules/derouleCombat";
import type { JournalEvent } from "@/src/core/rules/turnUndo";
import { presentsIci } from "@/src/core/rules/scenePresence";
import { getActiveCombatForCampaign, getCombatById, listCombatParticipants, listCombatsForCampaign, type CombatParticipantRow } from "@/src/server/repos/combats";
import { orderParticipants } from "@/src/server/services/combats";
import { budgetForTurn, ownTurnStamp } from "@/src/core/rules/turnBudget";
import { zTurnUsage } from "@/src/core/rules/rollWindow";
import { actionEpuisee } from "@/src/core/rules/tourSolo";
import type { ActionBudget } from "@/src/core/rules/actionBudget";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { bornesDuCombat, listJournalDesQuetes, listSessionEventsDepuis } from "@/src/server/repos/sessions";
import { versJournal } from "@/src/server/services/finDuJournal";
import { personnageDuJoueur } from "@/src/server/services/soloFin";

type TypedClient = SupabaseClient<Database>;
type Refus = { refus: "introuvable" | "interdit" };

export interface CombatsDuVolet {
  actif: {
    id: string;
    round: number;
    participants: ParticipantVu[];
    /** V3.2-68 : faux tant que le personnage n'a pas lancé son initiative (les rangs restent cachés). */
    initiativeLancee: boolean;
    /** V3.2-68 : l'économie d'action du personnage, en pastilles. */
    economie: { libelle: string; epuisee: boolean }[];
  } | null;
  passes: { id: string; nom: string | null; rounds: number; date: string }[];
}

/**
 * V3.2-67 (ADR 0120 §3) — Ce que le volet Combat du solo montre à
 * l'ouverture : le combat en cours (ordre d'initiative, qui joue, camps,
 * blessures en mots, distances en mètres ; jamais les PV, `vueDuCombatSolo`)
 * et l'historique des combats de la partie.
 *
 * Réservé à la personne qui joue ce personnage (`personnageDuJoueur`). Lu
 * au geste (ouvrir le volet), jamais en sondage (docs/QUOTAS.md).
 *
 * Coût : la campagne et le personnage (deux lectures), puis trois lectures
 * groupées (combat en cours, combats de la partie, scène), et les lignes du
 * combat en cours s'il y en a un.
 */
export async function lireCombatsDuVolet(supabase: TypedClient, params: { campaignId: string; userId: string }): Promise<CombatsDuVolet | Refus> {
  const qui = await personnageDuJoueur(supabase, params);
  if ("refus" in qui) return { refus: qui.refus };
  const [actif, tous, scene] = await Promise.all([
    getActiveCombatForCampaign(supabase, params.campaignId),
    listCombatsForCampaign(supabase, params.campaignId),
    getSceneState(supabase, params.campaignId),
  ]);
  let vueActive: CombatsDuVolet["actif"] = null;
  if (actif) {
    const lignes = await listCombatParticipants(supabase, actif.id);
    const zones = new Map<string, ZoneSolo>((scene ? presentsIci(scene) : []).map((p) => [p.entityId, p.zone]));
    const vues: LigneDeCombat[] = lignes.map((l) => ({
        id: l.id,
        label: l.label,
        entityId: l.entity_id,
        initiative: l.initiative,
        displayOrder: l.display_order,
        hpCurrent: l.hp_current,
        hpMax: l.hp_max,
        conditions: Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : [],
        isAlly: l.is_ally,
        hidden: l.hidden_from_players,
        pos: l.pos_x !== null && l.pos_y !== null ? { x: l.pos_x, y: l.pos_y } : null,
      }));
    // En solo, les PNJ jouent d'un trait entre deux tours du personnage : quand l'écran attend, c'est à lui (V3.2-68).
    const turnIndex = sortByInitiative(vues).findIndex((l) => l.entityId === qui.entityId);
    const participants = vueDuCombatSolo(vues, { turnIndex, pcEntityId: qui.entityId, zones });
    vueActive = {
      id: actif.id,
      round: actif.round,
      participants,
      initiativeLancee: initiativeDuPjLancee(vues, qui.entityId),
      economie: economieEnPastilles(economieDuTour(scene?.budgets[qui.entityId] ?? null, lignes, actif, qui.entityId)),
    };
  }
  const passes = tous
    .filter((c) => c.status === "ended")
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((c) => ({ id: c.id, nom: c.name, rounds: c.round, date: c.created_at }));
  return { actif: vueActive, passes };
}

/**
 * V4-64 (ADR 0151) — en combat, l'action et l'action bonus du personnage se
 * comptent sur le budget de la table (`turn_usage.budget` de sa ligne, daté de
 * son tour) ; la réaction et le déplacement restent ceux du budget de scène.
 * Aucune lecture de plus : les lignes sont déjà lues.
 */
function economieDuTour(
  scene: ActionBudget | null,
  lignes: CombatParticipantRow[],
  combat: { round: number; turn_index: number },
  pcEntityId: string,
): ActionBudget | null {
  const ligne = lignes.find((l) => l.entity_id === pcEntityId);
  if (!ligne) return scene;
  const ordre = orderParticipants(lignes);
  const stamp = ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, Math.max(0, ordre.findIndex((o) => o.id === ligne.id)));
  const lu = zTurnUsage.safeParse(ligne.turn_usage);
  const tour = budgetForTurn(lu.success ? lu.data.budget : undefined, stamp);
  const base = scene ?? { action: 1, bonus: 1, reaction: 1, movement: 0, free: 1 };
  return { ...base, action: actionEpuisee(tour) ? 0 : 1, bonus: tour.bonus };
}

/**
 * V3.2-67 — Le déroulé d'un combat de la partie, round par round
 * (`derouleDuCombat`), lu dans le journal de sa séance. `deroule: null` pour
 * un combat fini avant que les rounds soient marqués.
 *
 * Coût : la campagne et le personnage, le combat, puis (V4-374) ses bornes dans le journal de sa séance et ce qui est
 * entre elles, jamais toute la partie.
 */
export async function lireDerouleDuCombat(
  supabase: TypedClient,
  params: { campaignId: string; userId: string; combatId: string }
): Promise<{ deroule: RoundDeCombat[] | null } | Refus> {
  const qui = await personnageDuJoueur(supabase, params);
  if ("refus" in qui) return { refus: qui.refus };
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { refus: "introuvable" };
  if (!combat.session_id) return { deroule: null };
  const bornes = await bornesDuCombat(supabase, combat.session_id, combat.id);
  if (!bornes) return { deroule: null };
  const { debut, suivant } = bornes;
  const [lignes, ensuite] = await Promise.all([
    listSessionEventsDepuis(supabase, combat.session_id, debut, suivant === null ? {} : { jusqua: suivant }),
    // Un tour de ce combat a pu être annulé après l'ouverture du suivant (lui-même annulé).
    suivant === null ? [] : listJournalDesQuetes(supabase, combat.session_id, suivant + 1),
  ]);
  const journal: JournalEvent[] = [...lignes, ...ensuite.filter((e) => e.kind === "system")].map(versJournal);
  return { deroule: derouleDuCombat(journal, combat.id, combat.status === "running") };
}
