"use client";

import { useId } from "react";
import PoseSurLePlan from "@/components/shell/combat/plan/PoseSurLePlan";
import type { JetonPlan, Point } from "@/lib/ui/planCombat";

/**
 * V4-113 (brique C12), esquisse A choisie par l'auteur — la téléportation à la
 * table : la portée en cercle pointillé autour du jeton de la personne qui se
 * téléporte ; un toucher pose le point d'arrivée, qui dit tout de suite s'il
 * est trop loin ou occupé. La vue (lumière, sens) se vérifie au serveur, qui
 * refuse avec son message. V4-209 : dans le mode de pose commun du plan.
 */
export default function PoseTeleportation({
  jetons,
  lanceurId,
  porteeM,
  envoi,
  erreur = null,
  combatId = null,
  onValider,
  onAnnuler,
}: {
  jetons: readonly JetonPlan[];
  lanceurId: string;
  porteeM: number;
  envoi: boolean;
  erreur?: string | null;
  /** Le combat du plan : s'il est à l'écran, c'est lui qui prend la pose. */
  combatId?: string | null;
  onValider: (destination: Point) => void;
  onAnnuler: () => void;
}) {
  const cle = useId();
  return <PoseSurLePlan jetons={jetons} combatId={combatId} demande={{ cle, genre: "teleportation", lanceurId, porteeM, envoi, erreur, onValider, onAnnuler }} />;
}
