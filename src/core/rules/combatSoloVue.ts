import { sortByInitiative } from "./combat";
import type { WoundState } from "./combatPlayerView";
import { etatVisible } from "./etatVisible";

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

export function vueDuCombatSolo(
  lignes: readonly LigneDeCombat[],
  p: { turnIndex: number; pcEntityId: string | null; zones: ReadonlyMap<string, ZoneSolo> }
): ParticipantVu[] {
  const triees = sortByInitiative(lignes);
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
        enCours: index === p.turnIndex,
        soi,
      },
    ];
  });
}
