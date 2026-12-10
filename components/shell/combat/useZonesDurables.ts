"use client";

import { useEffect, useState } from "react";
import type { ZoneDurable } from "@/lib/ui/planCombat";
import { lireZonesDurables } from "@/lib/ui/planCombatApi";

/**
 * V4-108 — les zones qui durent du combat, pour le plan. Relues seulement
 * quand `cle` change (le tour, le nombre de jetons, un geste fait ici) :
 * jamais en boucle ni à chaque ligne reçue en temps réel (docs/QUOTAS.md).
 * Entre deux lectures, une zone suit son jeton sur le plan sans rien relire.
 */
export function useZonesDurables(campaignId: string, combatId: string | null, cle: string): ZoneDurable[] {
  const [zones, setZones] = useState<ZoneDurable[]>([]);
  useEffect(() => {
    if (!combatId) return;
    let vivant = true;
    void lireZonesDurables(campaignId, combatId).then((z) => {
      if (vivant) setZones(z);
    });
    return () => {
      vivant = false;
    };
  }, [campaignId, combatId, cle]);
  return combatId ? zones : [];
}
