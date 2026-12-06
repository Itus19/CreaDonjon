import { sortByInitiative } from "./combat";
import type { WoundState } from "./combatPlayerView";
import { etatVisible } from "./etatVisible";
import type { ActionBudget } from "./actionBudget";

/**
 * V3.2-67 (ADR 0120 §3) — Le combat en cours, tel que le volet Combat du solo
 * le montre : l'ordre d'initiative, qui joue, chaque camp, la blessure en un
 * mot et les conditions visibles, la distance en mètres (ADR 0059, 0077).
 * Jamais les PV ni la CA (règle 5), jamais une créature cachée.
 *
 * Le tour courant se compte sur TOUS les participants (le moteur avance
 * `turn_index` sur la liste entière, cachés compris), puis les cachés sont
 * retirés.
 *
 * Module PUR.
 */

export type ZoneSolo = "engaged" | "near" | "far";

export interface LigneDeCombat {
  id: string;
  label: string;
  entityId: string | null;
  initiative: number | null;
  displayOrder: number;
  hpCurrent: number | null;
  hpMax: number | null;
  conditions: readonly string[];
  isAlly: boolean;
  hidden: boolean;
  pos: { x: number; y: number } | null;
}

export interface ParticipantVu {
  id: string;
  label: string;
  camp: "allie" | "adverse";
  blessure: WoundState;
  conditions: string[];
  /** « à 4,5 m », ou la zone dite en mètres ; `null` pour le personnage lui-même ou sans repère. */
  distance: string | null;
  enCours: boolean;
  soi: boolean;
}

const ZONE_EN_METRES: Record<ZoneSolo, string> = {
  engaged: "au contact (1,5 m ou moins)",
  near: "à portée (9 m ou moins)",
  far: "au loin (plus de 9 m)",
};

/** La distance au personnage : euclidienne au demi-mètre si les deux jetons sont posés (ADR 0077), sinon la zone de la scène. */
export function distanceEnMetres(de: { x: number; y: number } | null, a: { x: number; y: number } | null, zone: ZoneSolo | null): string | null {
  if (de && a) {
    const m = Math.round(Math.hypot(a.x - de.x, a.y - de.y) * 2) / 2;
    return `à ${m.toLocaleString("fr-FR")} m`;
  }
  return zone ? ZONE_EN_METRES[zone] : null;
}

/** V3.2-68 : le personnage a-t-il lancé son initiative ? Tant que non, les rangs des PNJ restent cachés (ADR 0121, point 4). */
export function initiativeDuPjLancee(lignes: readonly Pick<LigneDeCombat, "entityId" | "initiative">[], pcEntityId: string | null): boolean {
  const pj = lignes.find((l) => l.entityId !== null && l.entityId === pcEntityId);
  return pj === undefined || pj.initiative !== null;
}

export function vueDuCombatSolo(
  lignes: readonly LigneDeCombat[],
  p: { turnIndex: number; pcEntityId: string | null; zones: ReadonlyMap<string, ZoneSolo> }
): ParticipantVu[] {
  // V3.2-68 : avant le jet du personnage, l'ordre d'entrée (aucun rang ne fuit) et personne ne joue encore.
  const lance = initiativeDuPjLancee(lignes, p.pcEntityId);
  const triees = lance ? sortByInitiative(lignes) : [...lignes].sort((a, b) => a.displayOrder - b.displayOrder);
  const pj = triees.find((l) => l.entityId !== null && l.entityId === p.pcEntityId) ?? null;
  return triees.flatMap((l, index) => {
    if (l.hidden) return [];
    const soi = l === pj;
    const etat = etatVisible({ hpCurrent: l.hpCurrent, hpMax: l.hpMax, conditions: l.conditions });
    const zone = l.entityId ? (p.zones.get(l.entityId) ?? null) : null;
    return [
      {
        id: l.id,
        label: l.label,
        // Le camp du personnage, quel que soit le côté qui a ouvert le combat (`is_ally` suit l'agresseur, ADR 0121).
        camp: (pj ? l.isAlly === pj.isAlly : l.isAlly) ? ("allie" as const) : ("adverse" as const),
        blessure: etat.blessure,
        conditions: etat.conditions,
        distance: soi ? null : distanceEnMetres(pj?.pos ?? null, l.pos, zone),
        enCours: lance && index === p.turnIndex,
        soi,
      },
    ];
  });
}

/** V3.2-68 — une ligne de la carte « Ordre d'initiative » du fil. */
export interface RangDInitiative {
  label: string;
  initiative: number | null;
  soi: boolean;
  camp: "allie" | "adverse";
}

/**
 * V3.2-68 (ADR 0120 §3) — La carte « Ordre d'initiative », posée dans le fil
 * une fois que le personnage a lancé : tout l'ordre, chaque rang, les camps
 * vus depuis lui. Jamais une créature cachée : la carte part au client (règle 5).
 */
export function carteDInitiative(lignes: readonly LigneDeCombat[], pcEntityId: string | null): RangDInitiative[] {
  const pj = lignes.find((l) => l.entityId !== null && l.entityId === pcEntityId) ?? null;
  return sortByInitiative(lignes)
    .filter((l) => !l.hidden)
    .map((l) => ({ label: l.label, initiative: l.initiative, soi: l === pj, camp: (pj ? l.isAlly === pj.isAlly : l.isAlly) ? ("allie" as const) : ("adverse" as const) }));
}

/** V3.2-68 — ceux qui jouent avant le personnage au premier round (règles 2024 : l'ordre d'initiative, surprise comprise). */
export function avantLePj<T extends Pick<LigneDeCombat, "id" | "entityId" | "initiative" | "displayOrder">>(lignes: readonly T[], pcEntityId: string): T[] {
  const ordre = sortByInitiative(lignes);
  const rang = ordre.findIndex((l) => l.entityId === pcEntityId);
  return rang < 0 ? [] : ordre.slice(0, rang);
}

/**
 * V3.2-68 — l'économie d'action du personnage en pastilles : ce qui lui reste
 * de son tour (ADR 0059 ; déplacement en mètres, ADR 0077). Sans budget
 * encore ouvert, un tour neuf, sans déplacement chiffré.
 */
export function economieEnPastilles(budget: Pick<ActionBudget, "action" | "bonus" | "reaction" | "movement"> & Partial<ActionBudget> | null): { libelle: string; epuisee: boolean }[] {
  const pastilles = [
    { libelle: "Action", epuisee: budget !== null && budget.action <= 0 },
    { libelle: "Action bonus", epuisee: budget !== null && budget.bonus <= 0 },
    { libelle: "Réaction", epuisee: budget !== null && budget.reaction <= 0 },
  ];
  if (budget) pastilles.push({ libelle: `Déplacement ${Math.max(0, budget.movement).toLocaleString("fr-FR")} m`, epuisee: budget.movement <= 0 });
  return pastilles;
}
