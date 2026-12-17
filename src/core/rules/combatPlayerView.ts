import type { TurnBudget } from "./turnBudget";
import { sortByInitiative } from "./combat";

/**
 * V3.1-102 (ADR 0040) — l'initiative vue par les joueurs.
 *
 * Les lignes viennent déjà filtrées de la base (`public.combat_player_view`) :
 * PV pour les alliés seulement, un état de blessure pour les adversaires,
 * jamais de CA. Ici, seulement l'ordre de passage et le tour en cours,
 * calculés par le MÊME tri que l'écran du MJ (`sortByInitiative`) : sans
 * cela, `turn_index` pourrait désigner un autre participant chez les joueurs.
 */
export type CombatSide = "ally" | "enemy";

/** Indemne (PV ≥ max), Blessé (> ½), En sang (> 0), Hors de combat (0). */
export type WoundState = "unhurt" | "hurt" | "bloodied" | "down";

export interface PlayerCombatRow {
  id: string;
  label: string;
  initiative: number | null;
  displayOrder: number;
  side: CombatSide;
  /** La fiche d'un allié (lien vers sa page) ; toujours `null` pour un adversaire. */
  entityId: string | null;
  conditions: string[];
  /** Allié seulement. */
  hp: { current: number | null; max: number | null; temp: number } | null;
  /** Adversaire seulement ; `null` si le MJ n'a pas saisi ses PV. */
  wound: WoundState | null;
  /** V3.1-166 (ADR 0076) : le budget du tour d'un allié tel que la base le garde (daté) ; `null` pour un adversaire ou s'il n'a encore rien dépensé. */
  budget: TurnBudget | null;
  /** V3.1-169 (ADR 0077) : la position sur le plan, en mètres ; `null` tant que le jeton n'est pas posé. */
  position: { x: number; y: number } | null;
  /** V3.1-183 (ADR 0078) : la créature est pilotée par cette joueuse. */
  mine: boolean;
  /** V3.1-183 : le nom de la forme portée par un allié (Forme sauvage) ; `null` sinon. */
  formLabel: string | null;
  /** V4-65 (esquisse A) : les lignes de ceux qu'il peut frapper au passage maintenant (allié seulement). */
  opportunites: string[];
  /** V4-109 (esquisse A) : les réactions offertes ce tour (Représailles), allié seulement ; absent : aucune. */
  reactions?: { regle: string; sourceId: string }[];
  /** V4-107 : un objet de sort (l'Arme spirituelle) : sur le plan, mais jamais une cible. */
  spellObject?: boolean;
  /** V4-146 (esquisse A) : les lignes dans l'aura desquelles le MJ a dit cet allié, sans plan ; absent : aucune. */
  dansLAuraDe?: string[];
  /** V4-163 : le tour (« round:rang ») où la réaction de cet allié est dépensée ; `null` : jamais ; absent : la vue ne le dit pas (avant la migration). */
  reactionAt?: string | null;
  /** V4-126 (esquisse A) : au round 1, le second tour d'un allié Voleur (son rang, et s'il est ouvert) ; absent : aucun. */
  secondTour?: { rang: number; ouvert: boolean };
  /**
   * V4-175 : la créature est morte (fiche à trois échecs, créature sans fiche à 0 PV), et depuis combien de minutes
   * de jeu (`null` : moment inconnu). Absent : vivante, ou la vue ne le dit pas (avant la migration). Un aperçu pour
   * « dans le délai » ; le serveur tranche au lancer.
   */
  mort?: { minutes: number | null };
}

export interface PlayerCombatParticipant extends PlayerCombatRow {
  /** Rang dans l'ordre de passage, à partir de 1. */
  order: number;
  isCurrent: boolean;
}

export function orderPlayerCombatView(
  rows: readonly PlayerCombatRow[],
  combat: { status: string; turnIndex: number }
): PlayerCombatParticipant[] {
  return sortByInitiative(rows).map((row, index) => ({
    ...row,
    order: index + 1,
    isCurrent: combat.status === "running" && index === combat.turnIndex,
  }));
}
