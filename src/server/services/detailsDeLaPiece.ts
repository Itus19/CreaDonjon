import "server-only";
import { planPourLeRecit, type PlanDuRecit } from "@/src/core/ai/planDuRecit";
import type { Point } from "@/src/core/rules/geometry";
import type { Room } from "@/src/core/schemas/blocks/rooms";
import type { SceneState } from "@/src/core/rules/scene";
import { MAIN_SPACE_KEY } from "@/src/core/worldgen/spacePlanEdits";
import { positionDuPj, type PlanDuLieu } from "@/src/server/services/scenePlan";

/**
 * V3.2-128 (ADR 0132, ADR 0104 §2) — le plan de la pièce pour le récit :
 * `planDuRecitPour` dit ce que l'espace contient (repères, sorties, place des
 * présents), sans lecture : le plan est tiré de blocs déjà lus. Depuis V4-21,
 * le récit ne signale plus de détail à poser : le décor vient du plan seul.
 */

/** Le nom d'une sortie tel que le personnage le connaît : l'extérieur, la salle principale, ou une pièce visible du wiki. */
function nommeur(roomsVues: readonly Room[]): (to: string) => string | null {
  return (to) => {
    if (to === "dehors") return "l'extérieur";
    if (to === MAIN_SPACE_KEY) return "la salle principale";
    return roomsVues.find((r) => r.id === to)?.name ?? null;
  };
}

/** Les places de la pièce, si elles sont à jour (même lieu, même pièce) et hors combat : en combat, elles vivent dans les lignes du combat. */
function placesAJour(scene: SceneState, pcId: string): Readonly<Record<string, Point>> {
  if (scene.activeCombatId || !positionDuPj(scene, pcId)) return {};
  return scene.positions?.at ?? {};
}

/**
 * Le plan pour le récit. `roomsVues` : les pièces que le joueur voit (déjà
 * filtrées, règle 5), seules à nommer une sortie. `people` : les présents
 * nommés comme le joueur les connaît.
 */
export function planDuRecitPour(
  lu: PlanDuLieu,
  scene: SceneState,
  params: {
    pcId: string;
    roomsVues: readonly Room[];
    people: readonly { id: string; name: string }[];
    /** V3.2-163 — dans la rue, les sorties se nomment d'après le tronçon (`rueDuRecit`). */
    nomDeSortie?: (to: string) => string | null;
  },
): PlanDuRecit {
  return planPourLeRecit({ plan: lu.plan, at: placesAJour(scene, params.pcId), pcId: params.pcId, people: params.people, nomDeSortie: params.nomDeSortie ?? nommeur(params.roomsVues) });
}
