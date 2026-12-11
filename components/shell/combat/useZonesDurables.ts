"use client";

import { useEffect, useState } from "react";
import type { ZoneDurable } from "@/lib/ui/planCombat";
import { lireZonesDurables } from "@/lib/ui/planCombatApi";
import { EFFETS_POSES } from "@/lib/ui/activationApi";

/**
 * V4-108 — les zones qui durent du combat, pour le plan. Relues seulement
 * quand `cle` change (le tour, le nombre de jetons, un geste fait ici) :
 * jamais en boucle ni à chaque ligne reçue en temps réel (docs/QUOTAS.md).
 * Entre deux lectures, une zone suit son jeton sur le plan sans rien relire.
 * Un effet posé depuis cette fenêtre (un sort lancé) les relit aussi, une fois.
 */
export function useZonesDurables(campaignId: string, combatId: string | null, cle: string): ZoneDurable[] {
  const [zones, setZones] = useState<ZoneDurable[]>([]);
  const [poses, setPoses] = useState(0);
  useEffect(() => {
    const relire = () => setPoses((n) => n + 1);
    window.addEventListener(EFFETS_POSES, relire);
    return () => window.removeEventListener(EFFETS_POSES, relire);
  }, []);
  useEffect(() => {
    if (!combatId) return;
    let vivant = true;
    void lireZonesDurables(campaignId, combatId).then((z) => {
      if (vivant) setZones(z);
    });
    return () => {
      vivant = false;
    };
  }, [campaignId, combatId, cle, poses]);
  return combatId ? zones : [];
}
