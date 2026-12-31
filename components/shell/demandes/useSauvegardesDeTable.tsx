"use client";

import dynamic from "next/dynamic";
import { useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { tableSauvegarde } from "@/lib/ui/demandesDeTable";
import type { VueDeLaDemande } from "@/lib/ui/demande";
import type { DemandeDeTable } from "@/lib/ui/pileDeLaTable";
import type { DemandeSauvegarde } from "@/lib/ui/sauvegardes";
import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";

const FenetreDeplacement = dynamic(() => import("@/components/shell/combat/FenetreDeplacement"));

/**
 * V3.1-112 et V4-147, réunis par V4-203 — des sauvegardes demandées, prêtes pour une pile, et la fenêtre qui annonce
 * ce qu'une réponse a fait bouger (Vague tonnante ratée). `qui` et `onRepondue` : stables d'un rendu à l'autre.
 */
export function useSauvegardesDeTable(p: { campaignId: string | null; vue: VueDeLaDemande; liste: readonly DemandeSauvegarde[]; qui: (d: DemandeSauvegarde) => string | null; onRepondue?: ((d: DemandeSauvegarde) => void) | undefined }): { demandes: DemandeDeTable[]; fenetre: ReactNode } {
  const { campaignId, vue, liste, qui, onRepondue } = p;
  const t = useTranslations("demande");
  const [annonces, setAnnonces] = useState<{ liste: AnnonceDeDeplacement[]; combatId: string | null } | null>(null);
  const demandes = useMemo(
    () => (campaignId ? liste.map((d) => tableSauvegarde({ campaignId, vue, t, apres: () => onRepondue?.(d) }, d, qui(d), (l, combatId) => setAnnonces({ liste: l, combatId }))) : []),
    [campaignId, vue, liste, qui, onRepondue, t]
  );
  const fenetre = annonces && campaignId ? <FenetreDeplacement annonces={annonces.liste} campaignId={campaignId} combatId={annonces.combatId} onFermer={() => setAnnonces(null)} /> : null;
  return { demandes, fenetre };
}
