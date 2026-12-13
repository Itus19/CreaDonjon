"use client";

import { useEffect, useState } from "react";
import type { ZoneDurable } from "@/lib/ui/planCombat";
import { lireZonesDurables, type ConduiteDeLigne } from "@/lib/ui/planCombatApi";
import { EFFETS_POSES } from "@/lib/ui/activationApi";

/**
 * V4-108 — les zones qui durent du combat, pour le plan. Relues seulement
 * quand `cle` change (le tour, le nombre de jetons, un geste fait ici) :
 * jamais en boucle ni à chaque ligne reçue en temps réel (docs/QUOTAS.md).
 * Entre deux lectures, une zone suit son jeton sur le plan sans rien relire.
 * Un effet posé depuis cette fenêtre (un sort lancé) les relit aussi, une fois.
 */
export function useZonesDurables(campaignId: string, combatId: string | null, cle: string): ZoneDurable[] {
  return useZonesEtConduites(campaignId, combatId, cle).zones;
}

/**
 * V4-114 (esquisse table A) — la même lecture, avec les pastilles de conduite
 * des lignes (le MJ seul les reçoit) : aucune requête de plus.
 */
export function useZonesEtConduites(campaignId: string, combatId: string | null, cle: string): { zones: ZoneDurable[]; conduites: ConduiteDeLigne[] } {
  const [lu, setLu] = useState<{ zones: ZoneDurable[]; conduites: ConduiteDeLigne[] }>({ zones: [], conduites: [] });
  const [poses, setPoses] = useState(0);
  useEffect(() => {
    const relire = () => setPoses((n) => n + 1);
    window.addEventListener(EFFETS_POSES, relire);
    return () => window.removeEventListener(EFFETS_POSES, relire);
  }, []);
  useEffect(() => {
    if (!combatId) return;
    let vivant = true;
    void lireZonesDurables(campaignId, combatId).then((r) => {
      if (vivant) setLu(r);
    });
    return () => {
      vivant = false;
    };
  }, [campaignId, combatId, cle, poses]);
  return combatId ? lu : { zones: [], conduites: [] };
}
