"use client";

import { useEffect, useState } from "react";
import { EFFETS_POSES, lienDePerception } from "@/lib/ui/activationApi";
import { cleDeRelecture, type LienDePerception } from "@/lib/ui/pacteDeLaChaine";

/**
 * V4-138 (esquisse 3A) — le lien de la Perception transférée de la joueuse : la créature par les sens de qui elle
 * perçoit. Lu au montage de l'écran de combat puis quand le round ou le tour change (`round:turnIndex`)
 * et après un effet posé par CET écran (V4-166 : sinon le bandeau attendait le tour suivant), seulement si
 * la fiche porte l'aptitude ; jamais par sondage (docs/QUOTAS.md). Une lecture ratée se journalise et laisse le bandeau tomber.
 */
export function useLienDePerception(entityId: string, campaignId: string, actif: boolean, round: number | null, turnIndex: number | null): LienDePerception | null {
  const [lien, setLien] = useState<LienDePerception | null>(null);
  const cle = cleDeRelecture(round, turnIndex);
  const [poses, setPoses] = useState(0);
  useEffect(() => {
    if (!actif) return;
    const relire = () => setPoses((n) => n + 1);
    window.addEventListener(EFFETS_POSES, relire);
    return () => window.removeEventListener(EFFETS_POSES, relire);
  }, [actif]);
  useEffect(() => {
    if (!actif) return;
    let annule = false;
    lienDePerception(entityId, campaignId, "")
      .then((lu) => {
        if (!annule) setLien(lu);
      })
      .catch((e: unknown) => {
        console.error("Lecture du lien de la Perception transférée en échec", e);
        if (!annule) setLien(null);
      });
    return () => {
      annule = true;
    };
  }, [entityId, campaignId, actif, cle, poses]);
  return actif ? lien : null;
}
