import type { Point } from "./geometry";
import { EN_FEU, estFeuGregeois } from "./objetsJetes";
import { dansLaZone, type ZonePosee } from "./zones";

/**
 * V4-195 — Tempête de neige (SRD 5.2.1) : « les flammes exposées dans la zone sont éteintes ». Une zone dont la
 * scène porte `douses_flames` éteint l'effet En feu (feu grégeois) de qui s'y trouve, au début de son tour, avant
 * qu'il ne brûle, et la flamme nue qu'il porte (torche, bougie, lampe allumées). Fonction PURE : les effets à retirer et le nom de la zone, ou `null`.
 */
export function feuxEteintsParLesZones(
  effets: readonly { instanceId: string; bearer: string; ruleKey?: string | null; effectId: string; tags?: readonly string[] }[],
  bearer: string,
  zones: readonly ZonePosee[],
  pos: Point | null,
): { instanceIds: string[]; zone: string } | null {
  if (!pos) return null;
  // Le feu grégeois qui la consume, et la flamme nue qu'elle porte (torche, bougie, lampe : `open_flame`).
  const feux = effets.filter((e) => e.bearer === bearer && ((estFeuGregeois(e.ruleKey) && e.effectId === EN_FEU) || e.tags?.includes("open_flame")));
  if (feux.length === 0) return null;
  const zone = zones.find((z) => z.zone.scene?.douses_flames === true && dansLaZone(z, pos));
  return zone ? { instanceIds: feux.map((f) => f.instanceId), zone: zone.label } : null;
}
