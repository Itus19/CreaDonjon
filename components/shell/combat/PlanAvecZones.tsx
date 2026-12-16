"use client";

import PlanCombat, { type PlanCombatProps } from "./PlanCombat";
import { useZonesDurables } from "./useZonesDurables";
import { gesteDeMur } from "@/lib/ui/planCombatApi";

/**
 * V4-108 (esquisse A) — le plan du combat avec ses zones qui durent. Les zones
 * se lisent quand le plan s'affiche (pas en mode Liste), puis quand `cle`
 * change (le tour, les jetons, un pas fait ici) : jamais en sondage. Le plan
 * lui-même ne charge toujours rien.
 */
export default function PlanAvecZones({ campaignId, combatId, cle, ...plan }: Omit<PlanCombatProps, "zonesDurables"> & { campaignId: string; combatId: string; cle: string }) {
  const zonesDurables = useZonesDurables(campaignId, combatId, cle);
  // V4-143 : poser un mur (deux touches) ou retourner son côté actif.
  return <PlanCombat {...plan} zonesDurables={zonesDurables} onMur={gesteDeMur(campaignId, combatId)} combatId={combatId} />;
}
