"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { lireAtelierDeMagie } from "@/lib/ui/atelierDeMagieApi";
import { grimoireAuJeu, type GrimoireAuJeu } from "@/lib/ui/grimoireAuJeu";

/**
 * V5-42 — les prix en points des sorts d'une personne, pour les boutons qui
 * les lancent ; `null` tant que rien n'est lu, ou quand la magie vient des règles.
 *
 * Coût (docs/QUOTAS.md) : une lecture à l'ouverture (`actif`), une quand
 * `relireQuand` change (un geste joué) ; aucun sondage.
 */
export function useGrimoire(p: { entityId: string | null; campaignId: string | null; actif: boolean; relireQuand?: unknown }): GrimoireAuJeu | null {
  const { entityId, campaignId, actif, relireQuand } = p;
  const t = useTranslations("atelierMagie");
  const [lu, setLu] = useState<GrimoireAuJeu | null>(null);
  useEffect(() => {
    if (!actif || !entityId) return;
    let annule = false;
    lireAtelierDeMagie(entityId, campaignId, t("illisible"))
      .then((vu) => {
        if (!annule) setLu(grimoireAuJeu(vu));
      })
      // Sans droit sur la fiche, ou magie des règles : les boutons gardent leur forme ordinaire, le serveur tranche.
      .catch((e: unknown) => console.warn("Prix des sorts non lus", e));
    return () => {
      annule = true;
    };
  }, [actif, entityId, campaignId, relireQuand, t]);
  return actif ? lu : null;
}
