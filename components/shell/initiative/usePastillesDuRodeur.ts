"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { choixDuRodeur } from "@/lib/ui/rodeurALaTable";
import type { ParametresJetCible } from "@/lib/ui/jetCibleOutil";

/**
 * V4-173 (esquisses 2A et 3A) — ce que le rôdeur Chasseur propose à l'attaque d'arme : Briseur de hordes sous le
 * résultat, Proie supérieure aux dégâts. `rodeur` est absent quand la fiche ne porte ni l'une ni l'autre ;
 * `savoir` dit si la fiche porte le Savoir du chasseur (esquisse 4A). Partagé par la fiche et par l'outil Initiative.
 */
export function usePastillesDuRodeur(
  classes: readonly { class: { kind: string; key?: string }; level: number; subclass?: { kind: string; key?: string } | null }[],
  choices: Readonly<Record<string, unknown>> | undefined
): { rodeur: ParametresJetCible["rodeur"]; savoir: boolean } {
  const t = useTranslations("outilDes");
  return useMemo(() => {
    const choix = choixDuRodeur({ classes, choices });
    return {
      rodeur: choix.briseur || choix.proieSuperieure ? { briseur: choix.briseur, proieSuperieure: choix.proieSuperieure, briseurTitre: t("briseurTitre"), proieTitre: t("proieTitre") } : undefined,
      savoir: choix.savoir,
    };
  }, [classes, choices, t]);
}
