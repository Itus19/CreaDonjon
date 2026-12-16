import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { capuchonBaisse, EFFET_LUMIERE } from "@/src/core/rules/lumieres";

/**
 * V4-187 (esquisse A) — les lumières allumées du sac, par ligne, lues dans les
 * effets du personnage : les minutes qui restent (arrondies au-dessus ;
 * `null` sans durée) et l'état du capuchon d'une lanterne.
 */
export function lumieresAllumees(effets: readonly ActiveDurableEffect[]): Record<string, { minutes: number | null; capuchonBaisse: boolean }> {
  const out: Record<string, { minutes: number | null; capuchonBaisse: boolean }> = {};
  for (const e of effets) {
    if (e.effectId !== EFFET_LUMIERE || !e.item?.startsWith("item:")) continue;
    out[e.item.slice("item:".length)] = { minutes: e.remainingRounds === null ? null : Math.ceil(e.remainingRounds / 10), capuchonBaisse: capuchonBaisse(e) };
  }
  return out;
}
