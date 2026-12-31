import type { HistorySummary } from "../schemas/blocks/historySummary";
import { terreMarqueeDuResume } from "../worldgen/history/present";
import type { AbstractWorld } from "../worldgen/world";
import { empreinteMagique, faitsMagiques, type Empreinte } from "./empreinte";
import type { TerreDeNaissance } from "./naissance";

/**
 * V5-46 — la terre d'un lieu de la carte, pour ce qui y naît : son climat, sa
 * magie, et ce que l'histoire en a fait (maudite, sacrée). `empreinte` : celle
 * du jour, si l'appelant l'a déjà ; sinon celle du présent de la carte. Pur.
 */
export function terreDuSite(monde: { world: AbstractWorld; history?: HistorySummary }, siteId: string, empreinte?: Empreinte): TerreDeNaissance {
  const biome = monde.world.sites.find((s) => s.id === siteId)?.settlement.biome;
  const e = empreinte ?? empreinteMagique(monde.world, faitsMagiques(monde.world.seed, monde.history), siteId, monde.world.presentYear);
  return { empreinte: { niveau: e.niveau, teinte: e.teinte }, sacree: terreMarqueeDuResume(monde.history, siteId)?.sacred ?? null, ...(biome ? { biome } : {}) };
}
