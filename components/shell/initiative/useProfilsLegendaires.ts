"use client";

import { useEffect, useState } from "react";
import { lireProfilsLegendaires, type ProfilsLegendairesLus } from "@/lib/ui/legendairesApi";

/**
 * V4-115 (F3, esquisse A) — les profils légendaires des lignes du combat, pour leurs pastilles sans les déplier.
 * Relus seulement quand `cle` change (les lignes du combat), jamais à chaque relecture (docs/QUOTAS.md).
 * Une lecture ratée laisse les pastilles venir du dépliage, comme avant ; elle est dite à la console.
 */
export function useProfilsLegendaires(campaignId: string, combatId: string | null, cle: string): ProfilsLegendairesLus {
  const [profils, setProfils] = useState<ProfilsLegendairesLus>({});
  useEffect(() => {
    if (!combatId || cle === "") return;
    let vivant = true;
    lireProfilsLegendaires(campaignId, combatId)
      .then((p) => {
        if (vivant) setProfils(p);
      })
      .catch((e: unknown) => console.error("Profils légendaires non lus", e));
    return () => {
      vivant = false;
    };
  }, [campaignId, combatId, cle]);
  return combatId ? profils : {};
}
