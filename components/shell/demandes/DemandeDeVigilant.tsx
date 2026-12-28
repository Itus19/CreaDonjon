"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { useCombatJoueuse } from "@/components/shell/combat/FournisseurCombatJoueuse";
import { tableVigilant } from "@/lib/ui/demandesDeTable";
import { pileDeLaPage } from "@/lib/ui/pileDeLaTable";
import { useDeposer } from "./useDeposer";

/**
 * V4-191, sur la carte commune depuis V4-203 — l'échange d'Initiative du don Vigilant, chez la joueuse : sa propre
 * offre, l'attente d'une réponse, ou la demande d'un allié. Montée une fois par la coquille joueuse ; elle lit la
 * vue partagée, qui ne porte `vigilant` qu'avant le premier tour : la demande s'en va d'elle-même ensuite.
 */
export default function DemandeDeVigilant() {
  const t = useTranslations("demande");
  const partage = useCombatJoueuse();
  const vue = partage?.vue;
  const campaignId = partage?.campaignId;
  const relire = partage?.relire;
  const demandes = useMemo(() => {
    if (!campaignId || vue?.kind !== "ok" || !vue.vigilant) return [];
    const demande = tableVigilant({ campaignId, combatId: vue.combat.id, vue: "joueuse", t, apres: () => relire?.() }, vue.vigilant, null);
    return demande ? [demande] : [];
  }, [campaignId, vue, relire, t]);
  useDeposer(pileDeLaPage, "vigilant", demandes);
  return null;
}
