import { zTurnBudget, type TurnBudget } from "@/src/core/rules/turnBudget";
import { objetCacheA } from "@/src/core/rules/solPiege";
import { CLE_DECALAGE_SECOND_TOUR, CLE_SECOND_TOUR, secondTourLu } from "@/src/core/rules/roublard";
import { offresOuvertes } from "@/src/core/rules/opportunite";
import { offresDeReaction } from "@/src/core/rules/reactionsAuxEvenements";
import { turnStamp } from "@/src/core/rules/rollWindow";
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { demandeEnCours } from "@/src/core/rules/finDeTour";
import { getActiveCombatForCampaign, getTurnEndRequest, listPlayerCombatViewRows, type PlayerCombatViewRow } from "@/src/server/repos/combats";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { rayonDeLAuraDuPaladin } from "@/src/core/rules/auras";
import { vueVigilantDeLaJoueuse, type VueVigilant } from "@/src/server/services/vigilantTable";
import { parseTableSettings, planVisibleAuxJoueuses } from "@/src/core/campaigns/tableSettings";
import {
  orderPlayerCombatView,
  type PlayerCombatParticipant,
  type PlayerCombatRow,
  type WoundState,
} from "@/src/core/rules/combatPlayerView";

type TypedClient = SupabaseClient<Database>;

export type PlayerCombatViewResult =
  | { kind: "forbidden" }
  | { kind: "none" }
  | {
      kind: "ok";
      combat: { id: string; name: string | null; status: string; round: number; turnIndex: number; updatedAt: string; createdAt: string; lighting: string; obstacles: Json; planVisible: boolean; finDeTour: { permis: boolean; demandee: boolean }; auras: { porteurId: string; rayonM: number }[] };
      participants: PlayerCombatParticipant[];
      /** V4-191 : la fenêtre de Vigilant de cette joueuse (avant le premier tour seulement) ; absent sinon. */
      vigilant?: VueVigilant;
    };

const WOUNDS: readonly WoundState[] = ["unhurt", "hurt", "bloodied", "down"];

/** Un budget mal formé (ou absent) se lit comme « rien de dépensé » : la fiche affiche un budget neuf. */
function budgetOf(value: Json | null | undefined): TurnBudget | null {
  const lu = zTurnBudget.safeParse(value);
  return lu.success ? lu.data : null;
}

function toConditions(value: Json): string[] {
  return Array.isArray(value) ? value.filter((c): c is string => typeof c === "string") : [];
}

/** V4-65 : les offres d'attaque d'opportunité d'un allié, celles du tour en cours seulement. */
function opportunitesOf(value: Json | null | undefined, stamp: string): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return offresOuvertes(Object.fromEntries(Object.entries(value).filter((e): e is [string, string] => typeof e[1] === "string")), stamp);
}

/** V4-109 : les réactions offertes à un allié (même colonne, clés `reaction:`), celles du tour en cours seulement. */
function reactionsOf(value: Json | null | undefined, stamp: string): { regle: string; sourceId: string }[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return offresDeReaction(Object.fromEntries(Object.entries(value).filter((e): e is [string, string] => typeof e[1] === "string")), stamp);
}

/** V4-195 (Croissance d'épines) : l'objet d'un sort qui se camoufle, qu'aucun personnage de la joueuse ne connaît, ne dit rien. */
function masquerLeSolPiege(row: PlayerCombatViewRow, miens: readonly string[]): PlayerCombatViewRow {
  return row.spell_object === true && objetCacheA(toConditions(row.conditions), miens) ? { ...row, label: "Quelqu'un", conditions: [], pos_x: null, pos_y: null } : row;
}

/** Adapte une ligne de la base (snake_case) vers le noyau ; ce qui n'est pas « allié » est traité en adversaire. */
function toRow(row: PlayerCombatViewRow, stamp: string, round: number): PlayerCombatRow {
  const ally = row.side === "ally";
  // V4-126 : le second tour lu comme sur le compte de tour du MJ (`secondTourLu`), avec les deux clés que la vue rend.
  const once: Record<string, string> = {};
  if (typeof row.second_turn_offset === "string") once[CLE_DECALAGE_SECOND_TOUR] = row.second_turn_offset;
  if (typeof row.second_turn === "string") once[CLE_SECOND_TOUR] = row.second_turn;
  const secondTour = ally ? secondTourLu({ reaction_at: null, once }, round, row.initiative) : null;
  return {
    id: row.id,
    label: row.label,
    initiative: row.initiative,
    displayOrder: Number(row.display_order),
    side: ally ? "ally" : "enemy",
    entityId: ally ? row.entity_id : null,
    conditions: toConditions(row.conditions),
    hp: ally ? { current: row.hp_current, max: row.hp_max, temp: row.temp_hp ?? 0 } : null,
    wound: !ally && WOUNDS.includes(row.wound as WoundState) ? (row.wound as WoundState) : null,
    budget: ally ? budgetOf(row.budget) : null,
    position: row.pos_x != null && row.pos_y != null ? { x: Number(row.pos_x), y: Number(row.pos_y) } : null,
    mine: row.mine === true,
    opportunites: ally ? opportunitesOf(row.opportunities, stamp) : [],
    reactions: ally ? reactionsOf(row.opportunities, stamp) : [],
    spellObject: row.spell_object === true,
    dansLAuraDe: ally && Array.isArray(row.in_aura_of) ? row.in_aura_of : [],
    ...(ally && row.reaction_at !== undefined ? { reactionAt: row.reaction_at } : {}),
    ...(secondTour && secondTour !== "a_lire" ? { secondTour } : {}),
    ...(row.dead === true ? { mort: { minutes: row.died_minutes_ago === null || row.died_minutes_ago === undefined ? null : Number(row.died_minutes_ago) } } : {}),
    formLabel: ally && row.form && typeof row.form === "object" && !Array.isArray(row.form) && typeof (row.form as { label?: unknown }).label === "string" ? (row.form as { label: string }).label : null,
  };
}

/**
 * V4-166 (maquette validée de l'écran de bataille) — l'Aura de protection des PJ alliés posés sur le plan, avec
 * son rayon, lue sur leurs blocs de personnage (publics, sous la RLS de la joueuse : un bloc illisible ne dessine
 * rien). Coût (QUOTAS) : une lecture, seulement s'il y a un PJ allié posé.
 */
async function aurasDesAllies(supabase: TypedClient, rows: readonly PlayerCombatViewRow[]): Promise<{ porteurId: string; rayonM: number }[]> {
  const poses = rows.filter((r) => r.side === "ally" && r.entity_id !== null && r.pos_x !== null && r.pos_y !== null);
  if (poses.length === 0) return [];
  const blocs = await listBlocksByTypeForEntities(supabase, [...new Set(poses.map((r) => r.entity_id!))], "character");
  return poses.flatMap((r) => {
    const rayon = rayonDeLAuraDuPaladin(blocs.find((b) => b.entity_id === r.entity_id)?.data);
    return rayon === null ? [] : [{ porteurId: r.id, rayonM: rayon }];
  });
}

/**
 * V3.1-102 (ADR 0040) — le combat en cours d'une campagne, tel qu'une joueuse
 * a le droit de le voir. Les colonnes viennent filtrées de la base
 * (`public.combat_player_view`) : ce service ne reçoit jamais de PV ni de CA
 * adverses, il n'a donc rien à cacher. Il ordonne avec le même tri que
 * l'écran du MJ, pour que le tour en cours désigne le même participant.
 *
 * Coût (QUOTAS) : deux lectures (le combat, la vue) par appel, plus la
 * campagne pour la garde.
 */
export async function getPlayerCombatView(supabase: TypedClient, campaignId: string, userId?: string): Promise<PlayerCombatViewResult> {
  // Lisible des seuls membres du monde (RLS `campaigns_select`) : sinon, refus.
  const campaign = await getCampaignById(supabase, campaignId);
  if (!campaign) return { kind: "forbidden" };

  const reglages = parseTableSettings(campaign.table_settings);
  const planVisible = planVisibleAuxJoueuses(reglages);
  const combat = await getActiveCombatForCampaign(supabase, campaignId);
  // V3.1-38 : un combat suspendu n'est plus en cours pour les joueuses — elles retrouvent leur fiche.
  if (!combat || combat.status === "paused") return { kind: "none" };

  // V4-191 : la fenêtre de Vigilant ne coûte une lecture de plus qu'avant le premier tour.
  // V4-170 : la demande de fin de tour ne se lit qu'en cours de combat, et seulement si la table la permet.
  const [rows, vigilant, demande] = await Promise.all([
    listPlayerCombatViewRows(supabase, combat.id),
    userId ? vueVigilantDeLaJoueuse(supabase, { campaignId, combat, userId }) : Promise.resolve(null),
    combat.status === "running" && reglages.player_can_end_turn ? getTurnEndRequest(supabase, combat.id) : Promise.resolve(null),
  ]);
  if (rows === null) return { kind: "forbidden" };
  const auras = planVisible ? await aurasDesAllies(supabase, rows) : [];
  const miens = rows.filter((r) => r.mine === true).map((r) => r.id);

  return {
    kind: "ok",
    combat: {
      id: combat.id,
      name: combat.name,
      status: combat.status,
      round: combat.round,
      turnIndex: combat.turn_index,
      updatedAt: combat.updated_at,
      // V4-163 : le début du combat borne l'historique des joueuses (ce qui s'est passé depuis).
      createdAt: combat.created_at,
      lighting: combat.lighting,
      // V4-161 : les obstacles peints se voient sur le plan, comme la lumière ; ce n'est pas un secret du MJ.
      // Plan caché (V4-174) : pas plus les cases que les positions.
      obstacles: planVisible ? combat.obstacles : [],
      // V4-174 : le MJ a montré le plan (ou la partie n'est pas à distance) ; sinon, aucune position n'est rendue.
      planVisible,
      // V4-170 (ADR 0177) : « Finir mon tour » se montre si la table le permet ; « Fin demandée… » tant que l'écran du MJ ne l'a pas passé.
      finDeTour: { permis: reglages.player_can_end_turn, demandee: demandeEnCours(demande, { round: combat.round, turnIndex: combat.turn_index }) },
      // V4-166 : les auras des PJ posés, pour le plan ; plan caché, aucune (elles diraient où sont les porteurs).
      auras,
    },
    // V4-174, règle 5 : plan caché, aucune position ne quitte le serveur.
    // V4-195 (Croissance d'épines), règle 5 : l'objet d'un sol piégé que son personnage n'a pas reconnu est masqué comme un adversaire caché.
    participants: orderPlayerCombatView(rows.map((r) => toRow(masquerLeSolPiege(planVisible ? r : { ...r, pos_x: null, pos_y: null }, miens), turnStamp(combat.round, combat.turn_index), combat.round)), { status: combat.status, turnIndex: combat.turn_index }),
    ...(vigilant ? { vigilant } : {}),
  };
}
