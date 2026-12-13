"use client";

import { useEffect, useState } from "react";
import { lireSavoirDuChasseur } from "@/lib/ui/combatJoueur";

/**
 * V4-173 (esquisse 4A) — le Savoir du chasseur d'une joueuse dont la fiche porte l'aptitude : ce que son PJ sait des
 * créatures qui portent sa Marque, par ligne du combat. Lu avec la vue et relu seulement quand le combat change
 * (`updatedAt` : un tour, une Marque posée ou rompue), jamais par sondage (docs/QUOTAS.md). Sans l'aptitude, aucune lecture.
 */
export function useSavoirDuChasseur(campaignId: string, actif: boolean, updatedAt: string): Record<string, string> {
  const [savoir, setSavoir] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!actif) return;
    let annule = false;
    void lireSavoirDuChasseur(campaignId).then((lu) => {
      if (!annule) setSavoir(lu);
    });
    return () => {
      annule = true;
    };
  }, [campaignId, actif, updatedAt]);
  return actif ? savoir : {};
}
