import { piegesAuPassage } from "@/src/core/rules/piegesDuPlan";
import type { Point } from "@/src/core/rules/geometry";
import type { PiegeDuPlan } from "./piegesApi";

/**
 * V4-96 (esquisse C) — sur l'écran de bataille du MJ, les jetons qui viennent
 * d'entrer sur un piège armé : on compare les positions reçues (glissé du MJ ou
 * pas d'une joueuse, au temps réel) aux précédentes, pour toute ligne : personnage
 * joueur ou créature du MJ. Le serveur reste seul juge
 * (repéré ou non, personnage joueur ou non, dés) : ceci ne fait que le prévenir.
 */

export interface LigneSurLePlan {
  id: string;
  entity_id: string | null;
  pos_x: number | null;
  pos_y: number | null;
}

export interface Passage {
  participantId: string;
  trapId: string;
  locationId: string;
}

const pos = (l: LigneSurLePlan): Point | null => (l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);

/** Les positions à garder pour la comparaison suivante. */
export function positionsDesLignes(lignes: readonly LigneSurLePlan[]): Map<string, Point | null> {
  return new Map(lignes.map((l) => [l.id, pos(l)]));
}

/**
 * Les passages depuis les positions précédentes. Une ligne jamais vue (premier
 * affichage, nouvelle créature) ne déclenche rien ; un jeton posé d'un coup sur
 * le plan (`null` → case) entre sur la case où il arrive.
 */
export function passagesSurLesPieges(avant: ReadonlyMap<string, Point | null>, lignes: readonly LigneSurLePlan[], pieges: readonly PiegeDuPlan[]): Passage[] {
  const armes = pieges.filter((p) => p.etat === "arme" && p.cases.length > 0);
  if (armes.length === 0) return [];
  const passages: Passage[] = [];
  for (const l of lignes) {
    if (!avant.has(l.id)) continue;
    const de = avant.get(l.id) ?? null;
    const vers = pos(l);
    if (!vers || (de && de.x === vers.x && de.y === vers.y)) continue;
    for (const trapId of piegesAuPassage(armes, de, vers)) {
      const p = armes.find((x) => x.id === trapId)!;
      passages.push({ participantId: l.id, trapId, locationId: p.locationId });
    }
  }
  return passages;
}

/**
 * À l'ouverture de l'écran : les jetons déjà posés sur un piège armé (entrés
 * pendant que l'écran du MJ était fermé, ou peints dessous). Le MJ décide : on
 * ne déclenche rien seul, on le lui propose.
 */
export function jetonsSurUnPiege(lignes: readonly (LigneSurLePlan & { label: string })[], pieges: readonly PiegeDuPlan[]): (Passage & { qui: string; nom: string })[] {
  const armes = pieges.filter((p) => p.etat === "arme" && p.cases.length > 0);
  return lignes.flatMap((l) => {
    const ici = pos(l);
    if (!ici) return [];
    return piegesAuPassage(armes, null, ici).map((trapId) => {
      const p = armes.find((x) => x.id === trapId)!;
      return { participantId: l.id, trapId, locationId: p.locationId, qui: l.label, nom: p.nom };
    });
  });
}
