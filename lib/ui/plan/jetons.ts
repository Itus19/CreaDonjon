import type { PlayerCombatParticipant } from "@/src/core/rules/combatPlayerView";
import { perceptionConditions } from "@/src/core/rules/perception";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import { hauteurEnVol } from "@/src/core/rules/enVol";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { arrondiDemi, type Point } from "./vue";

/** Le plan du combat (V4-208) : les jetons, leur mise à jour optimiste et le mouvement du tour. */

// --- Les jetons --------------------------------------------------------------

export type CampJeton = "ally" | "enemy" | "neutral";

export interface JetonPlan {
  id: string;
  label: string;
  /** `null` : pas encore posé sur le plan (il attend dans la réserve). */
  pos: Point | null;
  camp: CampJeton;
  /** Hors de combat : le jeton reste, grisé. */
  abattu: boolean;
  /** C'est son tour. */
  actif: boolean;
  /** V3.1-184 : vu du MJ seulement, un jeton Caché ou Invisible est marqué (contour pointillé). */
  discret?: "cache" | "invisible" | null;
  /** V4-182 (esquisse A) : en l'air, sa hauteur en mètres (badge « ↑6 ») ; absent ou `null` : au sol. */
  hauteur?: number | null;
  /** V4-209 : l'objet d'un sort (le centre d'une Toile, d'un mur), pas une créature : une pose ne le compte pas parmi les prises. */
  objetDeSort?: true;
}

export type LigneMj = Pick<CombatParticipantRow, "id" | "label" | "is_ally" | "source_kind" | "pos_x" | "pos_y" | "hp_max" | "hp_current"> &
  Partial<Pick<CombatParticipantRow, "conditions" | "summoned_by" | "rule_key" | "source_rule_key">>;

/** V3.1-184 : Invisible l'emporte sur Caché ; les états sont lus par le noyau (« Caché », « hidden »…). */
export function discretionDe(conditions: unknown): "cache" | "invisible" | null {
  if (!Array.isArray(conditions)) return null;
  const cles = perceptionConditions(conditions.filter((c): c is string => typeof c === "string"));
  if (cles.includes("invisible")) return "invisible";
  if (cles.includes("hidden")) return "cache";
  return null;
}

export type Lumiere = "bright" | "dim" | "dark";

/** V3.1-184 : le voile posé sur le plan selon la lumière du combat (rien en lumière vive). */
export function voileLumiere(lumiere: Lumiere | string | null | undefined): string | null {
  if (lumiere === "dim") return "bg-black/25";
  if (lumiere === "dark") return "bg-black/55";
  return null;
}

/** Une demi-position n'est pas une position : il faut les deux coordonnées. */
export function jetonsDepuisLignes(lignes: readonly LigneMj[], actifId: string | null): JetonPlan[] {
  return lignes.map((l) => ({
    id: l.id,
    label: l.label,
    pos: l.pos_x !== null && l.pos_y !== null ? { x: l.pos_x, y: l.pos_y } : null,
    // Un PJ (ligne venue d'une entité, `estUnPj`) est allié sans porter `is_ally`.
    camp: l.is_ally || l.source_kind === "entity" ? "ally" : "enemy",
    abattu: l.hp_max !== null && l.hp_current === 0,
    actif: l.id === actifId,
    discret: discretionDe(l.conditions),
    hauteur: hauteurEnVol(l.conditions),
    ...(estObjetDeSort({ summoned_by: l.summoned_by ?? null, rule_key: l.rule_key ?? null, source_rule_key: l.source_rule_key ?? null }) ? { objetDeSort: true as const } : {}),
  }));
}

export type LigneJoueuse = Pick<PlayerCombatParticipant, "id" | "label" | "side" | "position" | "wound" | "isCurrent"> & Partial<Pick<PlayerCombatParticipant, "conditions" | "spellObject">>;

export function jetonsDepuisVue(participants: readonly LigneJoueuse[]): JetonPlan[] {
  // V3.1-184 : un adversaire sans position n'a rien à faire dans la réserve « À poser » de la joueuse (elle ne le pose
  // jamais), et une ligne masquée (« Quelqu'un ») arrive sans position : elle n'y apparaît donc pas non plus.
  return participants.filter((p) => p.side !== "enemy" || p.position !== null).map((p) => ({
    id: p.id,
    label: p.label,
    pos: p.position,
    camp: p.side,
    abattu: p.wound === "down",
    actif: p.isCurrent,
    hauteur: hauteurEnVol(p.conditions),
    ...(p.spellObject ? { objetDeSort: true as const } : {}),
  }));
}

export type JetonPose = JetonPlan & { pos: Point };

export function repartir(jetons: readonly JetonPlan[]): { poses: JetonPose[]; reserve: JetonPlan[] } {
  const poses: JetonPose[] = [];
  const reserve: JetonPlan[] = [];
  for (const j of jetons) {
    if (j.pos) poses.push({ ...j, pos: j.pos });
    else reserve.push(j);
  }
  return { poses, reserve };
}

/** Deux lettres au plus, pour l'intérieur du jeton ; `?` pour un nom vide. */
export function initiales(label: string): string {
  const mots = label.trim().split(/\s+/).filter(Boolean);
  if (mots.length === 0) return "?";
  if (mots.length === 1) return mots[0].slice(0, 2).toUpperCase();
  return (mots[0][0] + mots[1][0]).toUpperCase();
}

// --- La mise à jour optimiste ------------------------------------------------

/** Un déplacement lâché, en attente de l'écho du serveur : la position AVANT et celle où l'on a posé. */
export interface Surcharge {
  base: Point | null;
  pos: Point | null;
}

function memePoint(a: Point | null, b: Point | null): boolean {
  if (a === null || b === null) return a === b;
  return Math.abs(a.x - b.x) < 0.005 && Math.abs(a.y - b.y) < 0.005;
}

/**
 * La position à montrer. Tant que la donnée reçue est encore celle d'avant le
 * lâcher, le jeton reste où on l'a posé ; dès qu'elle change (le serveur a
 * rattrapé, ou quelqu'un d'autre l'a bougé), elle l'emporte.
 */
export function positionAffichee(recue: Point | null, surcharge: Surcharge | undefined): Point | null {
  if (!surcharge) return recue;
  if (memePoint(recue, surcharge.base)) return surcharge.pos;
  return recue;
}

// --- Le mouvement du tour ----------------------------------------------------

export interface MouvementRecu {
  moved: number;
  speed: number;
  over: boolean;
}

export function resumeMouvement(m: MouvementRecu | null): { deplace: number; vitesse: number; depasse: boolean } | null {
  if (!m) return null;
  return { deplace: arrondiDemi(m.moved), vitesse: arrondiDemi(m.speed), depasse: m.over };
}
