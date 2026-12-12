"use client";

import type { ComponentProps } from "react";
import InitiativeTracker from "@/components/shell/InitiativeTracker";
import InterrupteurPlan from "./InterrupteurPlan";
import FilMele from "./FilMele";
import SaisieMjDistance from "./SaisieMjDistance";
import { useVueMj } from "./VueMjDistance";

/**
 * V4-165 — la vue « Bataille » du MJ à distance : l'outil Initiative (et son
 * écran de bataille, V4-158) dont le journal devient le fil de la partie, avec
 * en dernière ligne la saisie du MJ. Rien de plus n'est chargé : les données du
 * combat arrivent avec la page, le fil de la table est celui que le contexte du
 * jeu à distance tient déjà à jour.
 */
export default function BatailleMjDistance({ planMontreAuDepart, ...props }: Omit<ComponentProps<typeof InitiativeTracker>, "rendreLeFil" | "enPause" | "barrePlan"> & { planMontreAuDepart: boolean }) {
  const vue = useVueMj();
  return (
    <InitiativeTracker
      {...props}
      barrePlan={<InterrupteurPlan campaignId={props.campaignId} montreAuDepart={planMontreAuDepart} />}
      enPause={vue !== "bataille"}
      rendreLeFil={({ entrees, erreur, cartes }) => <FilMele estMj entrees={entrees} erreur={erreur} cartes={cartes} saisie={<SaisieMjDistance />} />}
    />
  );
}
