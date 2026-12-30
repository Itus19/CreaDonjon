import { z } from "zod";
import { zGeneratedWorldBlockData } from "./generatedWorld";
import { zHistoryPresent } from "./historySummary";
import { zInstantaneGarde } from "../../worldgen/history/sim/instantane";

/**
 * V4-285 (ADR 0215) — le monde généré rangé par rythme d'écriture, en trois blocs de la fiche de la frise, tous
 * réservés au MJ : `generated_world` garde le monde abstrait et le résumé de l'histoire (écrits à l'import et au
 * passage d'année) ; `world_pages` dit quelles villes, routes, figures… ont déjà leur page (écrit quand une page
 * naît) ; `world_season` garde le présent de l'histoire et l'instantané de la simulation (écrits à chaque saison
 * rattrapée). Un monde rangé à l'ancienne n'a que `generated_world`, entier : il se lit tel quel et se range à sa
 * première écriture (`rangementDuMonde.ts`).
 */
const base = zGeneratedWorldBlockData.shape;

export const zWorldPagesBlockData = z.object({
  __v: z.literal(1),
  places: base.places,
  factions: base.factions,
  roads: base.roads,
  ruinPages: base.ruinPages,
  fallenStates: base.fallenStates,
  figurePages: base.figurePages,
  artefactPages: base.artefactPages,
  placePages: base.placePages,
  storyPages: base.storyPages,
});
export type WorldPagesBlockData = z.infer<typeof zWorldPagesBlockData>;
export const DEFAULT_WORLD_PAGES_BLOCK_DATA: WorldPagesBlockData = { __v: 1, places: [], factions: [] };

export const zWorldSeasonBlockData = z.object({
  __v: z.literal(1),
  present: zHistoryPresent.optional(),
  simulation: zInstantaneGarde.optional(),
});
export type WorldSeasonBlockData = z.infer<typeof zWorldSeasonBlockData>;
export const DEFAULT_WORLD_SEASON_BLOCK_DATA: WorldSeasonBlockData = { __v: 1 };
